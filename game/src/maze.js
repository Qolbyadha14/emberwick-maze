// Maze generation: a seeded recursive-backtracker labyrinth per depth,
// braided with a few loops, then dressed with keys, gates, relics, oil
// flasks, thorn beds and warden posts. Placement is solvability-checked:
// every key sits in the region reachable before its gate, so the Sun Gate
// can always be reached by a player who explores.

import { DEPTHS, KEY_KINDS } from './config.js';
import { makeRng } from './random.js';

export const DIRS = [
  { id: 'N', dx: 0, dy: -1, bit: 1, opp: 4 },
  { id: 'E', dx: 1, dy: 0, bit: 2, opp: 8 },
  { id: 'S', dx: 0, dy: 1, bit: 4, opp: 1 },
  { id: 'W', dx: -1, dy: 0, bit: 8, opp: 2 },
];

export const keyOf = (x, y) => `${x},${y}`;

export function openNeighbours(maze, x, y) {
  const out = [];
  const walls = maze.walls[y * maze.cols + x];
  for (const d of DIRS) {
    if (walls & d.bit) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}

// Breadth-first distances + parents. `passable(x, y)` may veto cells
// (closed gates); the start cell is always allowed.
export function bfs(maze, start, passable = () => true) {
  const dist = new Map([[keyOf(start.x, start.y), 0]]);
  const parent = new Map();
  const queue = [{ ...start }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cd = dist.get(keyOf(cur.x, cur.y));
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const k = keyOf(n.x, n.y);
      if (dist.has(k) || !passable(n.x, n.y)) continue;
      dist.set(k, cd + 1);
      parent.set(k, cur);
      queue.push({ x: n.x, y: n.y });
    }
  }
  return { dist, parent };
}

export function pathTo(bfsResult, target) {
  if (!bfsResult.dist.has(keyOf(target.x, target.y))) return null;
  const path = [];
  let cur = { ...target };
  while (cur) {
    path.push(cur);
    cur = bfsResult.parent.get(keyOf(cur.x, cur.y));
  }
  return path.reverse();
}

function carveMaze(cols, rows, braid, rng) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const seen = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }];
  seen[(rows - 1) * cols] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx];
    });
    if (!options.length) { stack.pop(); continue; }
    const d = rng.pick(options);
    const nx = cur.x + d.dx, ny = cur.y + d.dy;
    walls[cur.y * cols + cur.x] &= ~d.bit;
    walls[ny * cols + nx] &= ~d.opp;
    seen[ny * cols + nx] = 1;
    stack.push({ x: nx, y: ny });
  }
  // Braid: knock through a few extra walls so loops reward route choice.
  const knockable = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    for (const d of [DIRS[1], DIRS[2]]) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx < cols && ny < rows && (walls[y * cols + x] & d.bit)) knockable.push({ x, y, d });
    }
  }
  rng.shuffle(knockable);
  const knockCount = Math.floor(knockable.length * braid);
  for (let i = 0; i < knockCount; i++) {
    const { x, y, d } = knockable[i];
    walls[y * cols + x] &= ~d.bit;
    walls[(y + d.dy) * cols + x + d.dx] &= ~d.opp;
  }
  return walls;
}

export function generateDepth(depthIndex, seedText) {
  const spec = DEPTHS[depthIndex];
  const rng = makeRng(`${seedText}:depth:${depthIndex}`);
  const { cols, rows } = spec;
  const start = { x: 0, y: rows - 1 };

  // Carve until the maze can host its gates properly: gates sit on
  // articulation cells of the solution route — cells whose removal
  // disconnects start from exit — so no braided loop bypasses a locked
  // gate. The Sun Gate is the farthest cell from the start.
  let maze, exit, solution, articulation, fromStart;
  for (let attempt = 0; attempt < 30; attempt++) {
    maze = { cols, rows, walls: carveMaze(cols, rows, spec.braid, rng) };
    fromStart = bfs(maze, start);
    exit = start;
    let best = -1;
    for (const [k, d] of fromStart.dist) {
      if (d > best) { best = d; const [x, y] = k.split(',').map(Number); exit = { x, y }; }
    }
    solution = pathTo(fromStart, exit);
    articulation = [];
    for (let i = 2; i < solution.length - 2; i++) {
      const cell = solution[i];
      const reach = bfs(maze, start, (x, y) => !(x === cell.x && y === cell.y));
      if (!reach.dist.has(keyOf(exit.x, exit.y))) articulation.push(i);
    }
    // Enough spaced articulation cells for every gate?
    let spaced = 0, last = -99;
    for (const i of articulation) {
      if (i >= 6 && i < solution.length - 4 && i - last >= 8) { spaced++; last = i; }
    }
    if (spaced >= spec.gates) break;
  }
  const onSolution = new Set(solution.map((c) => keyOf(c.x, c.y)));
  const degree = (x, y) => openNeighbours(maze, x, y).length;
  const taken = new Set([keyOf(start.x, start.y), keyOf(exit.x, exit.y)]);
  const gates = [], keys = [];
  let prevAt = 1;
  for (let g = 0; g < spec.gates; g++) {
    const want = Math.min(solution.length - 3,
      Math.max(prevAt + 6, Math.floor(solution.length * (g + 1) / (spec.gates + 1))));
    let at = want;
    const eligible = articulation.filter((i) => i >= prevAt + 6 && i < solution.length - 2
      && !taken.has(keyOf(solution[i].x, solution[i].y)));
    if (eligible.length) {
      at = eligible.reduce((bestI, i) => Math.abs(i - want) < Math.abs(bestI - want) ? i : bestI, eligible[0]);
    }
    prevAt = at;
    let cell = solution[Math.min(at, solution.length - 2)];
    while (taken.has(keyOf(cell.x, cell.y)) && at > 2) cell = solution[--at];
    const kind = KEY_KINDS[g % KEY_KINDS.length];
    gates.push({ x: cell.x, y: cell.y, kind: kind.id, open: false });
    taken.add(keyOf(cell.x, cell.y));
  }
  // Distance from the solution route, for placing detours that pay
  // without sending the player to the far side of the world.
  const detourDepth = new Map(solution.map((c) => [keyOf(c.x, c.y), 0]));
  const frontier = [...solution];
  for (let head = 0; head < frontier.length; head++) {
    const cur = frontier[head];
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const k = keyOf(n.x, n.y);
      if (detourDepth.has(k)) continue;
      detourDepth.set(k, detourDepth.get(keyOf(cur.x, cur.y)) + 1);
      frontier.push({ x: n.x, y: n.y });
    }
  }
  for (let g = 0; g < gates.length; g++) {
    const shut = new Set(gates.slice(g).map((gt) => keyOf(gt.x, gt.y)));
    const region = bfs(maze, start, (x, y) => !shut.has(keyOf(x, y)));
    const candidates = [];
    for (const [k, d] of region.dist) {
      if (taken.has(k) || d < 4) continue;
      const [x, y] = k.split(',').map(Number);
      // Prefer dead ends a short detour off the route: findable, not free.
      const detour = detourDepth.get(k) ?? 99;
      const score = (onSolution.has(k) ? 0 : 6) + (degree(x, y) === 1 ? 5 : 0)
        - Math.max(0, detour - 6) * 0.9 - d * 0.03 + rng.next() * 3;
      candidates.push({ x, y, score });
    }
    candidates.sort((a, b) => b.score - a.score);
    const spot = candidates[0] || { x: start.x + 1, y: start.y };
    keys.push({ x: spot.x, y: spot.y, kind: gates[g].kind, taken: false });
    taken.add(keyOf(spot.x, spot.y));
  }

  const scatter = (count, scoreFn) => {
    const candidates = [];
    for (const [k, d] of fromStart.dist) {
      if (taken.has(k) || d < 3) continue;
      const [x, y] = k.split(',').map(Number);
      candidates.push({ x, y, score: scoreFn(x, y, k, d) + rng.next() * 3 });
    }
    candidates.sort((a, b) => b.score - a.score);
    const chosen = [];
    for (const c of candidates) {
      if (chosen.length >= count) break;
      if (chosen.some((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < 4)) continue;
      chosen.push(c);
      taken.add(keyOf(c.x, c.y));
    }
    return chosen;
  };

  const relics = scatter(spec.relics, (x, y, k) =>
    (onSolution.has(k) ? 0 : 5) + (degree(x, y) === 1 ? 4 : 0))
    .map((c) => ({ ...c, taken: false }));
  const flasks = scatter(spec.flasks, (x, y, k, d) => d * 0.08)
    .map((c) => ({ ...c, taken: false }));
  const thorns = scatter(spec.thorns, (x, y, k) =>
    (degree(x, y) === 2 ? 3 : 0) + (onSolution.has(k) ? 0 : 2))
    .map((c) => ({ x: c.x, y: c.y }));
  const wardenPosts = scatter(spec.wardens, (x, y, k, d) => d * 0.15)
    .map((c) => ({ x: c.x, y: c.y }));

  return { spec, maze, start, exit, solution, gates, keys, relics, flasks, thorns, wardenPosts };
}

// Full solvability proof used by the local tests: walk the key/gate chain.
export function isSolvable(depth) {
  const held = new Set();
  const open = new Set();
  for (let round = 0; round <= depth.gates.length; round++) {
    const passable = (x, y) => {
      const gate = depth.gates.find((g) => g.x === x && g.y === y);
      return !gate || open.has(gate.kind) || held.has(gate.kind);
    };
    const reach = bfs(depth.maze, depth.start, passable);
    if (reach.dist.has(keyOf(depth.exit.x, depth.exit.y))) {
      // Exit reachable only counts if every gate on the way can open:
      // BFS already enforced that through `passable`.
      const path = pathTo(reach, depth.exit);
      const gatesOnPath = path.filter((c) => depth.gates.some((g) => g.x === c.x && g.y === c.y));
      if (gatesOnPath.every((c) => held.has(depth.gates.find((g) => g.x === c.x && g.y === c.y).kind))) return true;
    }
    let progressed = false;
    for (const k of depth.keys) {
      if (!held.has(k.kind) && reach.dist.has(keyOf(k.x, k.y))) { held.add(k.kind); progressed = true; }
    }
    for (const g of depth.gates) if (held.has(g.kind)) open.add(g.kind);
    if (!progressed) return false;
  }
  return false;
}
