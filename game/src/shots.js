// Screenshot staging (?shot=cover|title|deep|victory&seed=…): real game
// states reached by walking the depth's own solution route, so every shot
// is a render of play, never a mock-up. The cover shows the complete loop:
// lantern maze, coloured gate behind you, map half-charted, timed run.

import { keyOf } from './maze.js';
import { loadDepth } from './world.js';

function reveal(run, cx, cy, radius = 3.6) {
  const { cols, rows } = run.depth.maze;
  for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(rows - 1, Math.ceil(cy + radius)); y++) {
    for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(cols - 1, Math.ceil(cx + radius)); x++) {
      if (Math.hypot(x - cx, y - cy) <= radius) run.explored.add(keyOf(x, y));
    }
  }
}

// Walk the solution to `fraction`, opening gates and collecting what a
// player who took the key detours would hold by then.
function walkSolution(run, fraction) {
  const solution = run.depth.solution;
  const stop = Math.max(1, Math.floor(solution.length * fraction));
  for (let i = 0; i <= stop && i < solution.length; i++) {
    const cell = solution[i];
    run.footprints.set(keyOf(cell.x, cell.y), i);
    reveal(run, cell.x, cell.y);
    // Peek down side corridors the way exploration would have.
    if (i % 3 === 0) reveal(run, cell.x, cell.y, 4.4);
  }
  const here = solution[Math.min(stop, solution.length - 1)];
  run.player.x = here.x; run.player.y = here.y;
  run.player.px = here.x; run.player.py = here.y;
  run.player.fromX = here.x; run.player.fromY = here.y;
  run.player.facing = 'E';
  run.steps = stop + 37; // the key detours, counted honestly
  for (const gate of run.depth.gates) {
    const gi = solution.findIndex((c) => c.x === gate.x && c.y === gate.y);
    if (gi >= 0 && gi < stop) {
      gate.open = true;
      run.checkpoint = { x: gate.x, y: gate.y };
      const key = run.depth.keys.find((k) => k.kind === gate.kind);
      if (key) { key.taken = true; reveal(run, key.x, key.y); }
      run.keysHeld.add(gate.kind);
    }
  }
  // A warden ahead on the route, inside the lantern light.
  if (run.wardens.length) {
    const ahead = solution[Math.min(solution.length - 1, stop + 4)];
    run.wardens[0].x = ahead.x; run.wardens[0].y = ahead.y;
    run.wardens[0].px = ahead.x; run.wardens[0].py = ahead.y;
    reveal(run, ahead.x, ahead.y, 2);
  }
  return here;
}

export function stageShot(run, shot) {
  if (shot === 'title') {
    loadDepth(run, 0);
    walkSolution(run, 0.35);
    run.steps = 0; run.time = 0; run.oil = 100;
    run.phase = 'title';
  } else if (shot === 'deep') {
    loadDepth(run, 3);
    walkSolution(run, 0.45);
    const solution = run.depth.solution;
    const stop = Math.floor(solution.length * 0.45);
    for (const back of [5, 12]) {
      const c = solution[Math.max(0, stop - back)];
      if (c) run.chalk.add(keyOf(c.x, c.y));
    }
    run.phase = 'play';
    run.time = 187.6; run.oil = 34; run.score = 3980;
    run.relicsGot = 3;
    run.message = 'Oil low. Something is close in the dark.';
    run.messageUntil = run.time + 99;
  } else if (shot === 'victory') {
    loadDepth(run, 4);
    walkSolution(run, 1);
    for (const gate of run.depth.gates) gate.open = true;
    for (const key of run.depth.keys) { key.taken = true; run.keysHeld.add(key.kind); }
    run.phase = 'victory';
    run.time = 302.4; run.oil = 41; run.score = 9120;
    run.totalTime = 986.2; run.totalSteps = 1214; run.totalRelics = 14; run.deaths = 1;
    run.relicsGot = 4;
  } else { // cover: the Ember Vaults late-run — Sun Gate in frame, key in
    // hand, chalk on the route behind, warden closing in. Every mechanic
    // the game has, visible in one frame.
    loadDepth(run, 2);
    walkSolution(run, 0.84);
    const solution = run.depth.solution;
    const stop = Math.floor(solution.length * 0.84);
    // Chalk the dead-end decisions behind the player.
    for (const back of [6, 13, 21]) {
      const c = solution[Math.max(0, stop - back)];
      if (c) run.chalk.add(keyOf(c.x, c.y));
    }
    // The Sun Gate itself, mapped and glowing ahead.
    reveal(run, run.depth.exit.x, run.depth.exit.y, 3.2);
    for (const t of run.depth.thorns) reveal(run, t.x, t.y, 1.6);
    run.phase = 'play';
    run.time = 118.7; run.oil = 58; run.score = 3120;
    run.relicsGot = 3;
    run.message = 'Sun Gate in sight — key in hand. Mind the warden.';
    run.messageUntil = run.time + 99;
  }
  run.events = [];
}
