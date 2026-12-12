// Emberwick entry point: canvas, loop, phase changes, and draining world
// events into sound and particles. All rules live in world.js.

import { ensureAudio, isMuted, playCue, toggleMute } from './audio.js';
import { createInput } from './input.js';
import { draw, minimapToCell, screenToCell, spawnFx, updateFx } from './render.js';
import { stageShot } from './shots.js';
import { createRun, loadDepth, nextDepth, planPathTo, restartDepth, toggleChalk, update } from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
canvas.width = 1280;
canvas.height = 720;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'emberwick-1';
let run = createRun(seed);
const shot = params.get('shot');
if (shot) stageShot(run, shot);

const input = createInput(canvas, null);
let frames = 0;
let lastStatus = '';

function confirm() {
  ensureAudio();
  if (run.phase === 'title') {
    loadDepth(run, 0);
    run.phase = 'play';
  } else if (run.phase === 'clear') {
    nextDepth(run);
  } else if (run.phase === 'dark') {
    restartDepth(run);
  } else if (run.phase === 'victory') {
    run = createRun(`emberwick-${Math.floor(Math.random() * 90000 + 10000)}`);
    run.phase = 'play';
  }
}

function handleAction(action) {
  if (action.type === 'confirm') confirm();
  else if (action.type === 'mute') { ensureAudio(); toggleMute(); }
  else if (action.type === 'pause') {
    if (run.phase === 'play') { run.phase = 'paused'; run.showHelp = false; }
    else if (run.phase === 'paused') run.phase = 'play';
  } else if (action.type === 'help') {
    if (run.phase === 'play') { run.phase = 'paused'; run.showHelp = true; }
    else if (run.phase === 'paused') run.phase = 'play';
  } else if (action.type === 'chalk' && run.phase === 'play') {
    toggleChalk(run);
  } else if (action.type === 'restart' && (run.phase === 'play' || run.phase === 'paused')) {
    restartDepth(run);
  } else if (action.type === 'newSeed') {
    run = createRun(`emberwick-${Math.floor(Math.random() * 90000 + 10000)}`);
    run.phase = 'play';
  } else if (action.type === 'dirTap') {
    ensureAudio();
    if (run.phase === 'play') {
      run.queuedDir = action.dir;
      run.autoPath = [];
    }
  } else if (action.type === 'click') {
    ensureAudio();
    if (run.phase !== 'play') { confirm(); return; }
    const mini = minimapToCell(run, action.x, action.y);
    const cell = mini || (action.x < 884 ? screenToCell(run, action.x, action.y) : null);
    if (cell) planPathTo(run, cell.x, cell.y);
  }
}

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  for (const action of input.drainActions()) handleAction(action);
  update(run, dt, input);
  for (const event of run.events.splice(0)) {
    playCue(event.type);
    spawnFx(event.type, event.x, event.y);
  }
  updateFx(dt);
  draw(ctx, run, nowMs / 1000, isMuted());

  const line = `Depth ${run.depthIndex + 1}, ${run.phase}, oil ${Math.ceil(run.oil)}, score ${run.score}`;
  if (line !== lastStatus) { status.textContent = line; lastStatus = line; }
  frames++;
  if (shot && frames >= 3) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
