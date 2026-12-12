// World state and rules: the cartographer, her lantern oil, the Hollow
// Wardens, chalk marks, footprints, and the timed, counted run. Rendering
// reads this state; input only queues intentions into it.

import { DEPTHS, TUNING } from './config.js';
import { bfs, generateDepth, keyOf, openNeighbours, pathTo } from './maze.js';
import { makeRng } from './random.js';

export function createRun(seedText) {
  const run = {
    seedText,
    depthIndex: 0,
    phase: 'title', // title | play | clear | dark | victory | paused
    score: 0,
    totalTime: 0,
    totalSteps: 0,
    totalRelics: 0,
    deaths: 0,
    message: '',
    messageUntil: 0,
    events: [], // sound/particle cues for main.js to drain
  };
  loadDepth(run, 0);
  return run;
}

export function loadDepth(run, depthIndex) {
  run.depthIndex = depthIndex;
  run.depth = generateDepth(depthIndex, run.seedText);
  run.rng = makeRng(`${run.seedText}:play:${depthIndex}`);
  run.player = {
    x: run.depth.start.x, y: run.depth.start.y,
    px: run.depth.start.x, py: run.depth.start.y, // render position (cells)
    fromX: run.depth.start.x, fromY: run.depth.start.y,
    stepT: 1, stepDur: TUNING.stepSeconds, facing: 'E', moving: false,
  };
  run.checkpoint = { ...run.depth.start };
  run.oil = TUNING.startOil;
  run.time = 0;
  run.steps = 0;
  run.keysHeld = new Set();
  run.relicsGot = 0;
  run.explored = new Set();
  run.footprints = new Map(); // key -> step number last trodden
  run.chalk = new Set();
  run.autoPath = [];
  run.queuedDir = null;
  run.invulnUntil = 0;
  run.shake = 0;
  run.flash = 0;
  run.wardens = run.depth.wardenPosts.map((p) => ({
    x: p.x, y: p.y, px: p.x, py: p.y, fromX: p.x, fromY: p.y, stepT: 1, wait: run.rng.range(0, 0.4),
  }));
  revealAround(run, run.player.x, run.player.y);
  say(run, run.depth.spec.lesson, 5);
}

export function say(run, text, seconds = 3) {
  run.message = text;
  run.messageUntil = run.time + seconds;
}

function revealAround(run, cx, cy) {
  const r = TUNING.sightRadius;
  const { cols, rows } = run.depth.maze;
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(rows - 1, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(cols - 1, Math.ceil(cx + r)); x++) {
      if (Math.hypot(x - cx, y - cy) <= r) run.explored.add(keyOf(x, y));
    }
  }
}

export function mappedPercent(run) {
  const { cols, rows } = run.depth.maze;
  return Math.round(100 * run.explored.size / (cols * rows));
}

export function gateAt(run, x, y) {
  return run.depth.gates.find((g) => g.x === x && g.y === y);
}

export function canEnter(run, x, y) {
  const gate = gateAt(run, x, y);
  return !gate || gate.open || run.keysHeld.has(gate.kind);
}

function tryStep(run, dir, sprint) {
  const p = run.player;
  const next = openNeighbours(run.depth.maze, p.x, p.y).find((n) => n.dir.id === dir);
  p.facing = dir;
  if (!next) {
    run.events.push({ type: 'bump', x: p.x, y: p.y, dir });
    return false;
  }
  if (!canEnter(run, next.x, next.y)) {
    const gate = gateAt(run, next.x, next.y);
    say(run, `Locked. It wants the ${gate.kind} key.`, 2.5);
    run.events.push({ type: 'locked', x: next.x, y: next.y, kind: gate.kind });
    run.autoPath = [];
    return false;
  }
  p.fromX = p.x; p.fromY = p.y;
  p.x = next.x; p.y = next.y;
  p.stepT = 0;
  p.stepDur = sprint ? TUNING.sprintSeconds : TUNING.stepSeconds;
  p.moving = true;
  run.steps++;
  run.totalSteps++;
  run.footprints.set(keyOf(p.x, p.y), run.steps);
  revealAround(run, p.x, p.y);
  onEnterCell(run);
  return true;
}

function onEnterCell(run) {
  const { x, y } = run.player;
  const d = run.depth;
  const gate = gateAt(run, x, y);
  if (gate && !gate.open) {
    gate.open = true;
    run.checkpoint = { x, y };
    run.score += 150;
    say(run, `The ${gate.kind} gate grinds open. +150`, 3);
    run.events.push({ type: 'gate', x, y, kind: gate.kind });
  }
  for (const k of d.keys) {
    if (!k.taken && k.x === x && k.y === y) {
      k.taken = true;
      run.keysHeld.add(k.kind);
      run.score += 100;
      say(run, `${k.kind[0].toUpperCase() + k.kind.slice(1)} key in hand. Find its gate.`, 3);
      run.events.push({ type: 'key', x, y, kind: k.kind });
    }
  }
  for (const r of d.relics) {
    if (!r.taken && r.x === x && r.y === y) {
      r.taken = true;
      run.relicsGot++;
      run.totalRelics++;
      run.score += TUNING.relicScore;
      say(run, `Map fragment recovered. +${TUNING.relicScore}`, 2.5);
      run.events.push({ type: 'relic', x, y });
    }
  }
  for (const f of d.flasks) {
    if (!f.taken && f.x === x && f.y === y) {
      f.taken = true;
      run.oil = Math.min(TUNING.startOil, run.oil + TUNING.flaskOil);
      say(run, 'Lantern oil topped up.', 2);
      run.events.push({ type: 'flask', x, y });
    }
  }
  if (d.thorns.some((t) => t.x === x && t.y === y)) {
    run.oil = Math.max(0, run.oil - TUNING.thornOilLoss);
    run.flash = Math.max(run.flash, 0.25);
    say(run, 'Thorns! Oil spilled.', 1.6);
    run.events.push({ type: 'thorn', x, y });
  }
  if (x === d.exit.x && y === d.exit.y) finishDepth(run);
}

function finishDepth(run) {
  const par = run.depth.spec.par;
  const timeBonus = Math.max(0, Math.round((par - run.time) * 4));
  const mapBonus = mappedPercent(run) * 3;
  const oilBonus = Math.round(run.oil) * 4;
  run.lastClear = {
    depth: run.depthIndex + 1, name: run.depth.spec.name,
    time: run.time, steps: run.steps, par,
    base: TUNING.depthScore, timeBonus, mapBonus, oilBonus,
    total: TUNING.depthScore + timeBonus + mapBonus + oilBonus,
  };
  run.score += run.lastClear.total;
  run.events.push({ type: 'clear', x: run.depth.exit.x, y: run.depth.exit.y });
  run.phase = run.depthIndex >= DEPTHS.length - 1 ? 'victory' : 'clear';
}

export function rankFor(run) {
  const par = DEPTHS.reduce((s, d) => s + d.par, 0);
  const ratio = run.totalTime / par;
  if (ratio <= 0.75 && run.deaths === 0) return 'S — Master Cartographer';
  if (ratio <= 1.0) return 'A — Lantern Keeper';
  if (ratio <= 1.45) return 'B — Steady Mapper';
  return 'C — Out of the Dark, Barely';
}

// Click-to-path: only through cells already mapped, so the map you fill
// is the map you can travel by.
export function planPathTo(run, tx, ty) {
  if (!run.explored.has(keyOf(tx, ty))) {
    say(run, 'Unmapped. Walk it first, then click to return.', 2.5);
    return false;
  }
  const reach = bfs(run.depth.maze, { x: run.player.x, y: run.player.y },
    (x, y) => run.explored.has(keyOf(x, y)) && canEnter(run, x, y));
  const path = pathTo(reach, { x: tx, y: ty });
  if (!path || path.length < 2) return false;
  const dirs = [];
  for (let i = 1; i < path.length; i++) {
    const dx = path[i].x - path[i - 1].x, dy = path[i].y - path[i - 1].y;
    dirs.push(dx === 1 ? 'E' : dx === -1 ? 'W' : dy === 1 ? 'S' : 'N');
  }
  run.autoPath = dirs;
  run.events.push({ type: 'waypoint', x: tx, y: ty });
  return true;
}

export function toggleChalk(run) {
  const k = keyOf(run.player.x, run.player.y);
  if (run.chalk.has(k)) { run.chalk.delete(k); return; }
  if (run.chalk.size >= TUNING.chalkLimit) { say(run, 'Out of chalk.', 2); return; }
  run.chalk.add(k);
  run.events.push({ type: 'chalk', x: run.player.x, y: run.player.y });
}

function moveWarden(run, w, dt) {
  if (w.stepT < 1) {
    w.stepT = Math.min(1, w.stepT + dt / TUNING.wardenStepSeconds);
    w.px = w.fromX + (w.x - w.fromX) * w.stepT;
    w.py = w.fromY + (w.y - w.fromY) * w.stepT;
    return;
  }
  w.wait -= dt;
  if (w.wait > 0) return;
  w.wait = 0.05;
  const p = run.player;
  const reach = bfs(run.depth.maze, { x: w.x, y: w.y }, (x, y) => canEnter(run, x, y));
  const distToPlayer = reach.dist.get(keyOf(p.x, p.y));
  let target = null;
  if (distToPlayer !== undefined && distToPlayer <= 5 && distToPlayer > 0) {
    target = pathTo(reach, { x: p.x, y: p.y })[1]; // hunt
  } else {
    const options = openNeighbours(run.depth.maze, w.x, w.y)
      .filter((n) => canEnter(run, n.x, n.y));
    if (options.length) target = run.rng.pick(options); // patrol
  }
  if (!target) return;
  w.fromX = w.x; w.fromY = w.y;
  w.x = target.x; w.y = target.y;
  w.stepT = 0;
}

function checkWardenTouch(run) {
  if (run.time < run.invulnUntil) return;
  const p = run.player;
  const hit = run.wardens.some((w) => Math.hypot(w.px - p.px, w.py - p.py) < 0.38);
  if (!hit) return;
  run.oil = Math.max(0, run.oil - TUNING.wardenOilLoss);
  run.flash = 0.7;
  run.shake = 0.45;
  run.invulnUntil = run.time + 3;
  run.autoPath = [];
  // Wardens drift back to their posts after a strike: one mistake costs
  // oil and ground, not a death spiral in the same corridor.
  run.wardens.forEach((w, i) => {
    const post = run.depth.wardenPosts[i];
    w.x = post.x; w.y = post.y; w.px = post.x; w.py = post.y;
    w.fromX = post.x; w.fromY = post.y; w.stepT = 1; w.wait = 2.5;
  });
  say(run, 'A Hollow Warden! Oil spilled — it drifts back to its post.', 3);
  run.events.push({ type: 'wardenHit', x: p.x, y: p.y });
}

export function update(run, dt, input) {
  if (run.phase !== 'play') return;
  run.time += dt;
  run.totalTime += dt;
  const sprinting = input.sprint && run.player.moving;
  run.oil -= run.depth.spec.oilDrain * dt + (sprinting ? TUNING.sprintOilPerSecond * dt : 0);
  if (run.oil <= 0) {
    run.oil = 0;
    run.deaths++;
    run.phase = 'dark';
    run.events.push({ type: 'dark', x: run.player.x, y: run.player.y });
    return;
  }
  run.shake = Math.max(0, run.shake - dt);
  run.flash = Math.max(0, run.flash - dt * 1.6);

  const p = run.player;
  if (p.stepT < 1) {
    p.stepT = Math.min(1, p.stepT + dt / p.stepDur);
    const e = p.stepT;
    p.px = p.fromX + (p.x - p.fromX) * e;
    p.py = p.fromY + (p.y - p.fromY) * e;
    if (p.stepT >= 1) { p.moving = false; run.events.push({ type: 'step', x: p.x, y: p.y }); }
  }
  if (!p.moving && run.phase === 'play') {
    const dir = input.dir || run.queuedDir || run.autoPath.shift();
    run.queuedDir = null;
    if (dir) tryStep(run, dir, input.sprint);
  } else if (input.dir) {
    run.queuedDir = input.dir; // buffered turn: input answers at once
    run.autoPath = [];
  }
  for (const w of run.wardens) moveWarden(run, w, dt);
  checkWardenTouch(run);
}

export function restartDepth(run) {
  const keepScore = run.score;
  loadDepth(run, run.depthIndex);
  run.score = Math.max(0, keepScore - 200);
  run.phase = 'play';
  say(run, 'Relit at the depth mouth. −200', 3);
}

export function nextDepth(run) {
  loadDepth(run, Math.min(DEPTHS.length - 1, run.depthIndex + 1));
  run.phase = 'play';
}

export function exitCompass(run) {
  const reach = bfs(run.depth.maze, { x: run.player.x, y: run.player.y },
    (x, y) => canEnter(run, x, y));
  const dist = reach.dist.get(keyOf(run.depth.exit.x, run.depth.exit.y));
  const dx = run.depth.exit.x - run.player.x;
  const dy = run.depth.exit.y - run.player.y;
  const ns = dy < 0 ? 'N' : dy > 0 ? 'S' : '';
  const ew = dx > 0 ? 'E' : dx < 0 ? 'W' : '';
  return { steps: dist ?? null, bearing: (ns + ew) || 'here', dx, dy };
}

export function objective(run) {
  const d = run.depth;
  const shut = d.gates.find((g) => !g.open);
  if (!shut) return 'Reach the Sun Gate ★';
  if (run.keysHeld.has(shut.kind)) return `Open the ${shut.kind} gate.`;
  return `Find the ${shut.kind} key.`;
}
