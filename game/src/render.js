// Rendering: lantern-lit maze on the left, parchment map and the timed,
// counted run on the right. Explored corridors stay mapped but dim; the
// lantern's radius is the only fully lit ground, and it shrinks as oil dies.

import { DEPTHS, KEY_KINDS, TUNING, VIEW } from './config.js';
import { keyOf } from './maze.js';
import { cellHash } from './random.js';
import { exitCompass, mappedPercent, objective, rankFor } from './world.js';

const PANEL_X = VIEW.mazeWidth;
const particles = [];

export function spawnFx(type, x, y) {
  const colors = { key: '#ffd97a', relic: '#a8ecf5', flask: '#ffb37a', gate: '#e8dcc0',
    thorn: '#9fe870', wardenHit: '#ff6b5e', clear: '#fff0b8', chalk: '#ffffff', waypoint: '#ffd97a' };
  const n = type === 'clear' ? 70 : 16;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.6 + Math.random() * 2.2;
    particles.push({ x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.7,
      life: 0.7 + Math.random() * 0.7, age: 0, color: colors[type] || '#ffffff', size: 2 + Math.random() * 3 });
  }
}

export function updateFx(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 1.6 * dt;
    if (p.age >= p.life) particles.splice(i, 1);
  }
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function cameraFor(run) {
  const cell = VIEW.cell;
  const viewCols = VIEW.mazeWidth / cell;
  const viewRows = VIEW.height / cell;
  const { cols, rows } = run.depth.maze;
  const cx = Math.min(Math.max(run.player.px + 0.5, viewCols / 2), Math.max(viewCols / 2, cols - viewCols / 2));
  const cy = Math.min(Math.max(run.player.py + 0.5, viewRows / 2), Math.max(viewRows / 2, rows - viewRows / 2));
  let shakeX = 0, shakeY = 0;
  if (run.shake > 0) {
    shakeX = (Math.random() - 0.5) * 14 * run.shake;
    shakeY = (Math.random() - 0.5) * 14 * run.shake;
  }
  return { ox: (viewCols / 2 - cx) * cell + shakeX, oy: (viewRows / 2 - cy) * cell + shakeY, cell };
}

export function screenToCell(run, sx, sy) {
  const cam = cameraFor(run);
  return { x: Math.floor((sx - cam.ox) / cam.cell), y: Math.floor((sy - cam.oy) / cam.cell) };
}

export function minimapRect(run) {
  const { cols, rows } = run.depth.maze;
  const boxW = 356, boxH = 212;
  const cell = Math.min(boxW / cols, boxH / rows);
  const w = cell * cols, h = cell * rows;
  return { x: PANEL_X + 20 + (boxW - w) / 2, y: 128 + (boxH - h) / 2, w, h, cell };
}

export function minimapToCell(run, sx, sy) {
  const r = minimapRect(run);
  if (sx < r.x || sy < r.y || sx > r.x + r.w || sy > r.y + r.h) return null;
  return { x: Math.floor((sx - r.x) / r.cell), y: Math.floor((sy - r.y) / r.cell) };
}

function drawMaze(ctx, run, now) {
  const pal = run.depth.spec.palette;
  const cam = cameraFor(run);
  const { cols, rows, walls } = run.depth.maze;
  const p = run.player;
  ctx.fillStyle = pal.fog;
  ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);

  const x0 = Math.max(0, Math.floor(-cam.ox / cam.cell) - 1);
  const x1 = Math.min(cols - 1, Math.ceil((VIEW.mazeWidth - cam.ox) / cam.cell) + 1);
  const y0 = Math.max(0, Math.floor(-cam.oy / cam.cell) - 1);
  const y1 = Math.min(rows - 1, Math.ceil((VIEW.height - cam.oy) / cam.cell) + 1);
  const oilFrac = run.oil / TUNING.startOil;
  const sight = 1.6 + TUNING.sightRadius * (0.45 + 0.55 * oilFrac);

  // Floors: lit near the lantern, dim where mapped, dark where unknown.
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const sx = cam.ox + x * cam.cell, sy = cam.oy + y * cam.cell;
    const explored = run.explored.has(keyOf(x, y));
    const dist = Math.hypot(x - p.px, y - p.py);
    if (!explored) {
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      if (cellHash(x, y, 3) > 0.72) ctx.fillRect(sx + 8 + cellHash(x, y, 4) * 40, sy + 8 + cellHash(x, y, 5) * 40, 2, 2);
      continue;
    }
    ctx.fillStyle = (x + y) % 2 ? pal.floorA : pal.floorB;
    ctx.fillRect(sx, sy, cam.cell, cam.cell);
    // Worn flagstone variation: a hash-stable tint patch, grout lines and
    // the odd cracked tile, so no two corridors read the same.
    const tint = cellHash(x, y, 7);
    if (tint > 0.62) {
      ctx.fillStyle = tint > 0.85 ? 'rgba(255,240,210,0.10)' : 'rgba(0,0,0,0.13)';
      ctx.fillRect(sx + 3, sy + 3, cam.cell - 6, cam.cell - 6);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.20)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx + 1, sy + 1, cam.cell - 2, cam.cell - 2);
    if (cellHash(x, y, 8) > 0.78) {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      const cx0 = sx + 8 + cellHash(x, y, 11) * 30, cy0 = sy + 8 + cellHash(x, y, 12) * 30;
      ctx.moveTo(cx0, cy0);
      ctx.lineTo(cx0 + 10 + cellHash(x, y, 13) * 14, cy0 + 6 + cellHash(x, y, 14) * 12);
      ctx.lineTo(cx0 + 4 + cellHash(x, y, 15) * 10, cy0 + 18 + cellHash(x, y, 16) * 12);
      ctx.stroke();
    }
    // Stone speckle, stable per cell.
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(sx + 6 + cellHash(x, y, i) * 44, sy + 6 + cellHash(x, y, i + 9) * 44, 3, 2);
    }
    if (dist > sight) {
      ctx.fillStyle = `rgba(4,6,10,${Math.min(0.62, 0.25 + (dist - sight) * 0.12)})`;
      ctx.fillRect(sx, sy, cam.cell, cam.cell);
    }
  }

  // Footprints: the route you actually walked, fading with age.
  for (const [k, step] of run.footprints) {
    const [x, y] = k.split(',').map(Number);
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const age = Math.min(1, (run.steps - step) / 90);
    ctx.fillStyle = `rgba(255,232,180,${0.34 - age * 0.22})`;
    const sx = cam.ox + (x + 0.5) * cam.cell, sy = cam.oy + (y + 0.5) * cam.cell;
    ctx.beginPath(); ctx.arc(sx - 6, sy + 4, 3.2, 0, 7); ctx.arc(sx + 6, sy - 4, 3.2, 0, 7); ctx.fill();
  }

  drawEntities(ctx, run, cam, now, x0, x1, y0, y1);

  // Walls as hedged stone: thick, topped with light, speckled.
  const thick = 15;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const sx = cam.ox + x * cam.cell, sy = cam.oy + y * cam.cell;
    const w = walls[y * cols + x];
    if (!run.explored.has(keyOf(x, y))) {
      // Unmapped walls are a faint rumour in the dark, never a route.
      ctx.globalAlpha = 0.15;
      ctx.fillStyle = pal.wallTop;
      if (w & 1) ctx.fillRect(sx - 2, sy - thick / 2, cam.cell + 4, thick);
      if (w & 4) ctx.fillRect(sx - 2, sy + cam.cell - thick / 2, cam.cell + 4, thick);
      if (w & 8) ctx.fillRect(sx - thick / 2, sy - 2, thick, cam.cell + 4);
      if (w & 2) ctx.fillRect(sx + cam.cell - thick / 2, sy - 2, thick, cam.cell + 4);
      ctx.globalAlpha = 1;
      continue;
    }
    const dist = Math.hypot(x - p.px, y - p.py);
    const dim = dist > sight ? 0.45 : 1;
    ctx.globalAlpha = dim;
    const seg = (wx, wy, ww, wh) => {
      ctx.fillStyle = pal.wallDark;
      rr(ctx, wx, wy + 4, ww, wh, 6); ctx.fill();
      ctx.fillStyle = pal.wall;
      rr(ctx, wx, wy, ww, wh, 6); ctx.fill();
      // Brick courses: mortar lines along the segment with offset joints,
      // clipped to the segment so walls read as built stone, not bars.
      ctx.save();
      rr(ctx, wx, wy, ww, wh, 6); ctx.clip();
      ctx.strokeStyle = 'rgba(0,0,0,0.30)';
      ctx.lineWidth = 1.6;
      const horiz = ww >= wh;
      const along = horiz ? ww : wh, across = horiz ? wh : ww;
      for (let c = 1; c < 3; c++) {
        const off = (across / 3) * c;
        ctx.beginPath();
        if (horiz) { ctx.moveTo(wx, wy + off); ctx.lineTo(wx + ww, wy + off); }
        else { ctx.moveTo(wx + off, wy); ctx.lineTo(wx + off, wy + wh); }
        ctx.stroke();
      }
      for (let j = 0; j < Math.floor(along / 17); j++) {
        const off = 8 + j * 17 + (cellHash(x + j, y, 31) * 6 - 3);
        const lane = (j % 3) * (across / 3);
        ctx.beginPath();
        if (horiz) { ctx.moveTo(wx + off, wy + lane); ctx.lineTo(wx + off, wy + lane + across / 3); }
        else { ctx.moveTo(wx + lane, wy + off); ctx.lineTo(wx + lane + across / 3, wy + off); }
        ctx.stroke();
      }
      // Accent flecks: moss, ember dust or crystal, per depth palette.
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = dim * 0.35;
      for (let i = 0; i < 3; i++) {
        if (cellHash(x * 5 + i, y * 3, 33) < 0.45) continue;
        ctx.fillRect(wx + 3 + cellHash(x + i, y, 34) * Math.max(2, ww - 7),
          wy + 3 + cellHash(x, y + i, 35) * Math.max(2, wh - 6), 3.4, 2.4);
      }
      ctx.globalAlpha = dim;
      ctx.restore();
      ctx.fillStyle = pal.wallTop;
      rr(ctx, wx + 2, wy + 2, Math.max(2, ww - 4), Math.max(2, Math.min(7, wh - 4)), 4); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      const n = Math.floor(Math.max(ww, wh) / 14);
      for (let i = 0; i < n; i++) {
        const hx = wx + 4 + cellHash(x * 3 + i, y, 21) * Math.max(2, ww - 8);
        const hy = wy + 3 + cellHash(x, y * 3 + i, 22) * Math.max(2, wh - 6);
        ctx.fillRect(hx, hy, 3, 2);
      }
    };
    if (w & 1) seg(sx - 2, sy - thick / 2, cam.cell + 4, thick);
    if (w & 4) seg(sx - 2, sy + cam.cell - thick / 2, cam.cell + 4, thick);
    if (w & 8) seg(sx - thick / 2, sy - 2, thick, cam.cell + 4);
    if (w & 2) seg(sx + cam.cell - thick / 2, sy - 2, thick, cam.cell + 4);
    ctx.globalAlpha = 1;
  }

  drawActors(ctx, run, cam, now);

  // Lantern glow + vignette.
  const px = cam.ox + (p.px + 0.5) * cam.cell;
  const py = cam.oy + (p.py + 0.5) * cam.cell;
  const flicker = 1 + Math.sin(now * 11) * 0.02 + Math.sin(now * 23.7) * 0.015;
  const radius = sight * cam.cell * flicker;
  const glow = ctx.createRadialGradient(px, py, 10, px, py, radius);
  glow.addColorStop(0, 'rgba(255,205,110,0.30)');
  glow.addColorStop(0.55, 'rgba(255,180,80,0.10)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  const vig = ctx.createRadialGradient(px, py, radius * 0.55, px, py, radius * 1.5);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2,3,6,0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);

  if (run.flash > 0) {
    ctx.fillStyle = `rgba(220,50,40,${run.flash * 0.35})`;
    ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  }
  if (run.oil < 25 && run.phase === 'play') {
    const pulse = 0.10 + 0.08 * Math.sin(now * 6);
    ctx.strokeStyle = `rgba(255,120,60,${pulse + 0.25})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, VIEW.mazeWidth - 6, VIEW.height - 6);
  }
}

function cellCenter(cam, x, y) {
  return [cam.ox + (x + 0.5) * cam.cell, cam.oy + (y + 0.5) * cam.cell];
}

function drawEntities(ctx, run, cam, now, x0, x1, y0, y1) {
  const d = run.depth;
  const inView = (e) => e.x >= x0 && e.x <= x1 && e.y >= y0 && e.y <= y1 && run.explored.has(keyOf(e.x, e.y));
  const kindOf = (id) => KEY_KINDS.find((k) => k.id === id);

  // Thorn beds.
  for (const t of d.thorns) {
    if (!inView(t)) continue;
    const [cx, cy] = cellCenter(cam, t.x, t.y);
    ctx.fillStyle = 'rgba(60,90,40,0.45)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 6, 23, 13, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#8fc25e';
    ctx.lineWidth = 3.6;
    for (let i = 0; i < 9; i++) {
      const a = cellHash(t.x, t.y, i + 30) * Math.PI * 2;
      const len = 15 + cellHash(t.x, t.y, i + 40) * 14;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 4, cy + Math.sin(a) * 4);
      ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.fillStyle = '#e05a7d';
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd7e2';
    ctx.beginPath(); ctx.arc(cx - 1.5, cy - 1.5, 1.8, 0, 7); ctx.fill();
  }
  // Oil flasks.
  for (const f of d.flasks) {
    if (f.taken || !inView(f)) continue;
    const [cx, cy] = cellCenter(cam, f.x, f.y);
    const bob = Math.sin(now * 3 + f.x) * 2;
    ctx.fillStyle = 'rgba(255,170,80,0.25)';
    ctx.beginPath(); ctx.arc(cx, cy + bob, 17, 0, 7); ctx.fill();
    ctx.fillStyle = '#c47b33';
    rr(ctx, cx - 8, cy - 6 + bob, 16, 19, 5); ctx.fill();
    ctx.fillStyle = '#8a5420';
    ctx.fillRect(cx - 4, cy - 13 + bob, 8, 8);
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath(); ctx.arc(cx, cy + 3 + bob, 5, 0, 7); ctx.fill();
  }
  // Map fragments (relics).
  for (const r of d.relics) {
    if (r.taken || !inView(r)) continue;
    const [cx, cy] = cellCenter(cam, r.x, r.y);
    const bob = Math.sin(now * 2.6 + r.y * 2) * 3;
    ctx.fillStyle = 'rgba(120,220,235,0.28)';
    ctx.beginPath(); ctx.arc(cx, cy + bob, 18, 0, 7); ctx.fill();
    ctx.fillStyle = '#a8ecf5';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 14 + bob); ctx.lineTo(cx + 10, cy + bob);
    ctx.lineTo(cx, cy + 14 + bob); ctx.lineTo(cx - 10, cy + bob);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, cy + bob, 3.5, 0, 7); ctx.fill();
  }
  // Keys.
  for (const k of d.keys) {
    if (k.taken || !inView(k)) continue;
    const [cx, cy] = cellCenter(cam, k.x, k.y);
    const bob = Math.sin(now * 3.4 + k.x * 3) * 2.5;
    const kind = kindOf(k.kind);
    ctx.fillStyle = 'rgba(255,220,130,0.30)';
    ctx.beginPath(); ctx.arc(cx, cy + bob, 19, 0, 7); ctx.fill();
    ctx.strokeStyle = kind.color;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx - 8, cy + bob, 8, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 1, cy + bob); ctx.lineTo(cx + 16, cy + bob); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 10, cy + bob); ctx.lineTo(cx + 10, cy + 8 + bob);
    ctx.moveTo(cx + 16, cy + bob); ctx.lineTo(cx + 16, cy + 9 + bob); ctx.stroke();
  }
  // Gates: barred doors in their key's colour.
  for (const g of d.gates) {
    if (!inView(g)) continue;
    const [cx, cy] = cellCenter(cam, g.x, g.y);
    const kind = kindOf(g.kind);
    if (g.open) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      rr(ctx, cx - 24, cy - 24, 48, 48, 6); ctx.fill();
      ctx.fillStyle = kind.color;
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OPEN', cx, cy + 5);
      continue;
    }
    const glowPulse = 0.30 + Math.sin(now * 3.6 + g.x) * 0.10;
    ctx.fillStyle = kind.color;
    ctx.globalAlpha = glowPulse;
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = kind.dark;
    rr(ctx, cx - 25, cy - 25, 50, 50, 7); ctx.fill();
    ctx.strokeStyle = kind.color;
    ctx.lineWidth = 3;
    rr(ctx, cx - 25, cy - 25, 50, 50, 7); ctx.stroke();
    ctx.lineWidth = 4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * 14, cy - 21); ctx.lineTo(cx + i * 14, cy + 21); ctx.stroke();
    }
    ctx.fillStyle = kind.color;
    ctx.beginPath(); ctx.arc(cx, cy, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#14100a';
    ctx.beginPath(); ctx.arc(cx, cy - 2, 3.4, 0, 7); ctx.fill();
    ctx.fillRect(cx - 2, cy, 4, 7);
  }
  // Chalk marks: bold white crosses, readable at screenshot size.
  for (const k of run.chalk) {
    const [x, y] = k.split(',').map(Number);
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const [cx, cy] = cellCenter(cam, x, y);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.arc(cx, cy, 17, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 13); ctx.lineTo(cx + 13, cy + 13);
    ctx.moveTo(cx + 13, cy - 13); ctx.lineTo(cx - 13, cy + 13);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
  // The Sun Gate: always worth finding, beacon-bright when mapped.
  const exit = d.exit;
  if (exit.x >= x0 && exit.x <= x1 && exit.y >= y0 && exit.y <= y1) {
    const [cx, cy] = cellCenter(cam, exit.x, exit.y);
    const pulse = 1 + Math.sin(now * 4) * 0.08;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 62 * pulse);
    grad.addColorStop(0, 'rgba(255,244,190,0.95)');
    grad.addColorStop(0.5, 'rgba(255,205,85,0.38)');
    grad.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, 62 * pulse, 0, 7); ctx.fill();
    // Slow-turning sun rays behind the arch.
    ctx.save();
    ctx.translate(cx, cy - 2);
    ctx.rotate(now * 0.35);
    ctx.fillStyle = 'rgba(255,217,122,0.55)';
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, -34); ctx.lineTo(5, -20); ctx.lineTo(-5, -20);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(cx, cy + 10, 24, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 24, cy + 10); ctx.lineTo(cx - 24, cy + 27);
    ctx.moveTo(cx + 24, cy + 10); ctx.lineTo(cx + 24, cy + 27); ctx.stroke();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(cx, cy - 4, 11, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(20,14,4,0.78)';
    rr(ctx, cx - 42, cy + 30, 84, 19, 9); ctx.fill();
    ctx.fillStyle = '#ffd97a';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('☀ SUN GATE', cx, cy + 44);
  }
  // Start marker.
  if (inView(d.start)) {
    const [cx, cy] = cellCenter(cam, d.start.x, d.start.y);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('START', cx, cy + 24);
  }
}

function drawActors(ctx, run, cam, now) {
  // Hollow Wardens: hooded, hollow-eyed, unmistakable.
  for (const w of run.wardens) {
    if (!run.explored.has(keyOf(Math.round(w.px), Math.round(w.py)))) continue;
    const [cx, cy] = cellCenter(cam, w.px, w.py);
    const sway = Math.sin(now * 5 + w.x) * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 23, 18, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b1f42';
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy + 24);
    ctx.lineTo(cx - 12, cy + 16); ctx.lineTo(cx - 6, cy + 24);
    ctx.lineTo(cx, cy + 16); ctx.lineTo(cx + 6, cy + 24);
    ctx.lineTo(cx + 12, cy + 16); ctx.lineTo(cx + 18, cy + 24);
    ctx.quadraticCurveTo(cx + 19, cy - 16, cx + sway, cy - 26);
    ctx.quadraticCurveTo(cx - 19, cy - 16, cx - 18, cy + 24);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7d68b8';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.fillStyle = '#0b0714';
    ctx.beginPath(); ctx.arc(cx + sway, cy - 10, 12, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff5e4d';
    ctx.beginPath(); ctx.arc(cx + sway - 5, cy - 11, 3, 0, 7); ctx.arc(cx + sway + 5, cy - 11, 3, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,94,77,0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx + sway, cy - 2, 5, 0.3, Math.PI - 0.3); ctx.stroke();
  }

  // The cartographer, lantern in one hand, key in the other. Drawn large
  // enough to read at screenshot size: cloak, hood, satchel, held key.
  const p = run.player;
  const [cx, cy] = cellCenter(cam, p.px, p.py);
  const bob = p.moving ? Math.abs(Math.sin(now * 16)) * 3.5 : Math.sin(now * 2.4) * 1.4;
  const blink = run.time < run.invulnUntil && Math.floor(now * 10) % 2 === 0;
  ctx.globalAlpha = blink ? 0.45 : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 18, 6, 0, 0, 7); ctx.fill();
  // Cloak with a lighter shoulder and dark hem.
  ctx.fillStyle = '#c25733';
  ctx.beginPath();
  ctx.moveTo(cx - 17, cy + 24 - bob);
  ctx.quadraticCurveTo(cx - 18, cy - 10 - bob, cx, cy - 17 - bob);
  ctx.quadraticCurveTo(cx + 18, cy - 10 - bob, cx + 17, cy + 24 - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e07a4a';
  ctx.beginPath();
  ctx.moveTo(cx - 17, cy + 24 - bob);
  ctx.quadraticCurveTo(cx - 18, cy - 10 - bob, cx - 4, cy - 16 - bob);
  ctx.quadraticCurveTo(cx - 8, cy + 4 - bob, cx - 6, cy + 24 - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8f3d22';
  ctx.fillRect(cx - 17, cy + 15 - bob, 34, 9);
  ctx.fillStyle = '#ffd97a';
  ctx.fillRect(cx - 3, cy + 16 - bob, 6, 7);
  // Head + hood + scarf.
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(cx, cy - 19 - bob, 11.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#d96f3f';
  ctx.beginPath(); ctx.arc(cx, cy - 23 - bob, 13, Math.PI * 0.92, Math.PI * 2.08); ctx.fill();
  ctx.fillStyle = '#a8431f';
  rr(ctx, cx - 12, cy - 13 - bob, 24, 6, 3); ctx.fill();
  ctx.fillStyle = '#2b1c12';
  ctx.beginPath(); ctx.arc(cx - 4.5, cy - 18 - bob, 2, 0, 7); ctx.arc(cx + 4.5, cy - 18 - bob, 2, 0, 7); ctx.fill();
  // Map satchel with a rolled chart poking out.
  ctx.fillStyle = '#f4ead2';
  rr(ctx, cx - 24, cy - 6 - bob, 6, 15, 3); ctx.fill();
  ctx.fillStyle = '#e8dcc0';
  rr(ctx, cx - 23, cy + 3 - bob, 14, 16, 2); ctx.fill();
  ctx.strokeStyle = '#9a8a68'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.strokeStyle = '#b5502f'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx - 20, cy + 8 - bob); ctx.lineTo(cx - 13, cy + 12 - bob); ctx.stroke();
  // Held key, opposite the lantern, in its gate's colour.
  const heldKind = KEY_KINDS.find((k) => run.keysHeld.has(k.id));
  if (heldKind) {
    const kx2 = cx - 21, ky2 = cy - 8 - bob + Math.sin(now * 3.2) * 1.5;
    ctx.fillStyle = 'rgba(255,220,130,0.35)';
    ctx.beginPath(); ctx.arc(kx2, ky2, 15, 0, 7); ctx.fill();
    ctx.strokeStyle = heldKind.color;
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(kx2 - 6, ky2, 6.5, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(kx2, ky2); ctx.lineTo(kx2 + 14, ky2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(kx2 + 8, ky2); ctx.lineTo(kx2 + 8, ky2 + 7);
    ctx.moveTo(kx2 + 14, ky2); ctx.lineTo(kx2 + 14, ky2 + 8); ctx.stroke();
  }
  // Lantern, held toward facing.
  const face = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[p.facing];
  const lx = cx + face[0] * 23 + (face[1] ? 15 : 0);
  const ly = cy + face[1] * 17 + 5 - bob;
  ctx.fillStyle = 'rgba(255,205,110,0.55)';
  ctx.beginPath(); ctx.arc(lx, ly, 19, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a2c18';
  rr(ctx, lx - 7.5, ly - 10, 15, 20, 3); ctx.fill();
  ctx.fillStyle = '#ffd97a';
  rr(ctx, lx - 4.5, ly - 6, 9, 13, 2); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(lx, ly, 3, 0, 7); ctx.fill();
  ctx.globalAlpha = 1;

  // Compass needle to the Sun Gate, orbiting the lantern light.
  const compass = exitCompass(run);
  if (compass.steps !== null && compass.steps > 0) {
    const ang = Math.atan2(compass.dy, compass.dx);
    const nx = cx + Math.cos(ang) * 52, ny = cy + Math.sin(ang) * 52;
    ctx.save();
    ctx.translate(nx, ny);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(255,217,122,0.92)';
    ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -6); ctx.lineTo(-3, 0); ctx.lineTo(-7, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // Particles (cell space).
  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, 1 - pt.age / pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(cam.ox + pt.x * cam.cell, cam.oy + pt.y * cam.cell, pt.size, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMinimap(ctx, run, now) {
  const r = minimapRect(run);
  const { cols, rows, walls } = run.depth.maze;
  ctx.fillStyle = '#e6d7b4';
  rr(ctx, PANEL_X + 14, 98, 368, 250, 10); ctx.fill();
  ctx.strokeStyle = '#8a744a';
  ctx.lineWidth = 2;
  rr(ctx, PANEL_X + 14, 98, 368, 250, 10); ctx.stroke();
  ctx.fillStyle = '#5c4a2a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`MAP — ${mappedPercent(run)}% charted`, PANEL_X + 26, 120);

  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (!run.explored.has(keyOf(x, y))) continue;
    const sx = r.x + x * r.cell, sy = r.y + y * r.cell;
    ctx.fillStyle = '#c9b183';
    ctx.fillRect(sx, sy, r.cell, r.cell);
    ctx.strokeStyle = 'rgba(92,74,42,0.85)';
    ctx.lineWidth = Math.max(1, r.cell * 0.16);
    const w = walls[y * cols + x];
    ctx.beginPath();
    if (w & 1) { ctx.moveTo(sx, sy); ctx.lineTo(sx + r.cell, sy); }
    if (w & 4) { ctx.moveTo(sx, sy + r.cell); ctx.lineTo(sx + r.cell, sy + r.cell); }
    if (w & 8) { ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + r.cell); }
    if (w & 2) { ctx.moveTo(sx + r.cell, sy); ctx.lineTo(sx + r.cell, sy + r.cell); }
    ctx.stroke();
  }
  const dot = (x, y, color, rad) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(r.x + (x + 0.5) * r.cell, r.y + (y + 0.5) * r.cell, rad, 0, 7); ctx.fill();
  };
  for (const k of run.depth.keys) if (!k.taken && run.explored.has(keyOf(k.x, k.y))) {
    dot(k.x, k.y, KEY_KINDS.find((c) => c.id === k.kind).dark, Math.max(3, r.cell * 0.32));
  }
  for (const g of run.depth.gates) if (run.explored.has(keyOf(g.x, g.y))) {
    dot(g.x, g.y, g.open ? '#7a9a5c' : '#a33b2e', Math.max(3, r.cell * 0.34));
  }
  for (const w of run.wardens) if (run.explored.has(keyOf(w.x, w.y))) dot(w.x, w.y, '#7a2e8f', Math.max(3, r.cell * 0.3));
  // Exit star: marked from the first minute, route still to earn.
  const ex = r.x + (run.depth.exit.x + 0.5) * r.cell;
  const ey = r.y + (run.depth.exit.y + 0.5) * r.cell;
  ctx.fillStyle = '#d99413';
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(now * 1.5);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? 4.5 : 10;
    const a = i * Math.PI / 5 - Math.PI / 2;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
  dot(run.depth.start.x, run.depth.start.y, '#5c4a2a', 3.5);
  const pulse = 5 + Math.sin(now * 6) * 1.4;
  dot(run.player.x, run.player.y, '#b5502f', pulse);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(r.x + (run.player.x + 0.5) * r.cell, r.y + (run.player.y + 0.5) * r.cell, pulse, 0, 7);
  ctx.stroke();
}

function statBox(ctx, x, y, label, value, color = '#f2e8d0') {
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  rr(ctx, x, y, 84, 56, 8); ctx.fill();
  ctx.fillStyle = '#9fb0a8';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + 42, y + 18);
  ctx.fillStyle = color;
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText(value, x + 42, y + 45);
}

function drawPanel(ctx, run, now, muted) {
  const pal = run.depth.spec.palette;
  ctx.fillStyle = '#10161d';
  ctx.fillRect(PANEL_X, 0, VIEW.width - PANEL_X, VIEW.height);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(PANEL_X, 0, 3, VIEW.height);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('EMBERWICK', PANEL_X + 22, 42);
  ctx.fillStyle = '#c8d4cc';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Depth ${run.depthIndex + 1} of ${DEPTHS.length} — ${run.depth.spec.name}`, PANEL_X + 22, 68);
  ctx.fillStyle = '#7e8f88';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`seed ${run.seedText}`, PANEL_X + 22, 88);

  drawMinimap(ctx, run, now);

  const y = 362;
  statBox(ctx, PANEL_X + 18, y, 'TIME', formatTime(run.time));
  statBox(ctx, PANEL_X + 110, y, 'STEPS', String(run.steps));
  statBox(ctx, PANEL_X + 202, y, 'SCORE', String(run.score), '#ffd97a');
  statBox(ctx, PANEL_X + 294, y, 'PAR', formatTime(run.depth.spec.par), '#a8ecf5');

  // Lantern oil: the clock that bites.
  ctx.fillStyle = '#9fb0a8';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LANTERN OIL', PANEL_X + 20, y + 82);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  rr(ctx, PANEL_X + 20, y + 90, 356, 18, 9); ctx.fill();
  const oilFrac = run.oil / TUNING.startOil;
  ctx.fillStyle = oilFrac < 0.25 ? '#ff6b4a' : oilFrac < 0.5 ? '#f0a04a' : '#ffd97a';
  if (oilFrac > 0.01) { rr(ctx, PANEL_X + 20, y + 90, 356 * oilFrac, 18, 9); ctx.fill(); }
  ctx.fillStyle = '#14100a';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.ceil(run.oil)}`, PANEL_X + 198, y + 104);

  // Keys held + relics.
  let kx = PANEL_X + 20;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb0a8';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('KEYS', kx, y + 136);
  kx += 46;
  for (const kind of KEY_KINDS) {
    const held = run.keysHeld.has(kind.id);
    const inDepth = run.depth.gates.some((g) => g.kind === kind.id);
    if (!inDepth) continue;
    ctx.globalAlpha = held ? 1 : 0.28;
    ctx.strokeStyle = kind.color;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(kx + 7, y + 131, 6, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(kx + 12, y + 131); ctx.lineTo(kx + 26, y + 131); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(kx + 21, y + 131); ctx.lineTo(kx + 21, y + 138); ctx.stroke();
    ctx.globalAlpha = 1;
    kx += 38;
  }
  ctx.fillStyle = '#a8ecf5';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`◆ fragments ${run.relicsGot}/${run.depth.relics.length}`, PANEL_X + 220, y + 137);

  // Objective + compass.
  const compass = exitCompass(run);
  ctx.fillStyle = 'rgba(255,217,122,0.12)';
  rr(ctx, PANEL_X + 18, y + 150, 360, 58, 9); ctx.fill();
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`Objective: ${objective(run)}`, PANEL_X + 32, y + 176);
  ctx.fillStyle = '#c8d4cc';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(compass.steps === null
    ? 'Sun Gate ★ barred — a locked gate holds the route.'
    : `Sun Gate ★ ${compass.steps} steps ${compass.bearing}, shortest open route.`,
  PANEL_X + 32, y + 198);

  if (run.message && run.time < run.messageUntil) {
    ctx.fillStyle = '#f2e8d0';
    ctx.font = 'italic 15px Georgia, serif';
    wrapText(ctx, run.message, PANEL_X + 22, y + 234, 356, 19);
  }

  ctx.fillStyle = '#7e8f88';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('WASD / arrows walk · Shift sprint (burns oil)', PANEL_X + 22, VIEW.height - 52);
  ctx.fillText(`Click mapped ground to path · C chalk · P pause · M ${muted ? 'unmute' : 'mute'}`, PANEL_X + 22, VIEW.height - 32);
  ctx.fillText('R relight depth · N new seed · H help', PANEL_X + 22, VIEW.height - 13);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word; cy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

function overlayCard(ctx, title, lines, accent = '#ffd97a') {
  ctx.fillStyle = 'rgba(5,8,12,0.72)';
  ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  const w = 640, h = 150 + lines.length * 30;
  const x = (VIEW.mazeWidth - w) / 2, y = (VIEW.height - h) / 2;
  ctx.fillStyle = 'rgba(16,22,29,0.96)';
  rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  rr(ctx, x, y, w, h, 16); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText(title, VIEW.mazeWidth / 2, y + 62);
  ctx.fillStyle = '#e8e0cc';
  ctx.font = '18px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.mazeWidth / 2, y + 108 + i * 30));
}

function drawOverlay(ctx, run) {
  if (run.phase === 'title') {
    ctx.fillStyle = 'rgba(5,8,12,0.55)';
    ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd97a';
    ctx.font = 'bold 84px Georgia, serif';
    ctx.fillText('EMBERWICK', VIEW.mazeWidth / 2, 190);
    ctx.fillStyle = '#f2e8d0';
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillText("The Cartographer's Maze", VIEW.mazeWidth / 2, 232);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#d8e2da';
    const lines = [
      'Five lantern-lit depths. One Sun Gate at the end of each.',
      'Chart the maze as you walk — the map fills with every corridor,',
      'keys open coloured gates, wardens spill your oil,',
      'and the run is timed and counted, step by step.',
      '',
      'WASD / arrows walk · Shift sprint · click mapped ground to path',
      'C chalk a dead end · P pause · M mute',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.mazeWidth / 2, 300 + i * 30));
    ctx.fillStyle = '#ffd97a';
    rr(ctx, VIEW.mazeWidth / 2 - 150, 540, 300, 58, 12); ctx.fill();
    ctx.fillStyle = '#241a08';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('▶  ENTER THE MAZE', VIEW.mazeWidth / 2, 578);
    ctx.fillStyle = '#9fb0a8';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(`seed ${run.seedText} · press Enter or click`, VIEW.mazeWidth / 2, 632);
  } else if (run.phase === 'clear' && run.lastClear) {
    const c = run.lastClear;
    overlayCard(ctx, `Depth ${c.depth} Charted`, [
      c.name,
      `Time ${formatTime(c.time)}  ·  par ${formatTime(c.par)}  ·  ${c.steps} steps`,
      `Depth ${c.base}  +  time ${c.timeBonus}  +  map ${c.mapBonus}  +  oil ${c.oilBonus}`,
      `Score ${run.score}`,
      '',
      'Enter — descend to the next depth',
    ]);
  } else if (run.phase === 'dark') {
    overlayCard(ctx, 'The Lantern Dies', [
      'Darkness takes the corridor, the map, the way back.',
      `Depth ${run.depthIndex + 1} · ${formatTime(run.time)} · ${run.steps} steps · ${mappedPercent(run)}% charted`,
      '',
      'Enter — relight this depth (−200 score)',
    ], '#ff8a6b');
  } else if (run.phase === 'victory') {
    overlayCard(ctx, '☀ The Sun Gate Opens', [
      'Five depths charted. The map is whole, the lantern still lit.',
      `Total time ${formatTime(run.totalTime)}  ·  ${run.totalSteps} steps  ·  ${run.totalRelics} fragments`,
      `Final score ${run.score}`,
      `Rank: ${rankFor(run)}`,
      '',
      'Enter — a new seed, a new maze',
    ]);
  } else if (run.phase === 'paused') {
    overlayCard(ctx, run.showHelp ? 'How to Play' : 'Paused', [
      'Reach the Sun Gate ★ before the lantern oil runs out.',
      'Keys open gates of their colour. Flasks refill oil.',
      'Wardens hunt within 5 steps — their touch spills oil,',
      'then they drift back to their posts. Sprint past them.',
      'Thorns spill oil. Sprinting burns it. Wrong turns cost both.',
      'Click mapped ground to path there. C chalks a dead end.',
      '',
      'P / Esc — resume',
    ]);
  }
}

export function draw(ctx, run, now, muted) {
  ctx.save();
  drawMaze(ctx, run, now);
  drawPanel(ctx, run, now, muted);
  drawOverlay(ctx, run);
  ctx.restore();
}
