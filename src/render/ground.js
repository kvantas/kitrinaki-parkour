// Terrain: column-by-column ground with a world-anchored dirt texture and a
// grass band, plus loops drawn as thick bands on pillars.

import { groundAt } from '../game/terrain.js';
import { makeCanvas } from './sprites.js';
import { hash } from './hash.js';

const TILE = 64;
const BAND = 0.9;        // loop band thickness (m)
const PX = 16;

// Seamless dirt tile: speckles and a few stones, derived only from tile coordinates.
function buildDirt(ground) {
  const cv = makeCanvas(TILE, TILE), g = cv.getContext('2d');
  g.fillStyle = ground.fill; g.fillRect(0, 0, TILE, TILE);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const h = hash(y * TILE + x + 77);
    if (h < 0.07) g.fillStyle = ground.dark;
    else if (h > 0.96) g.fillStyle = ground.light;
    else continue;
    g.fillRect(x, y, 1, 1);
  }
  for (let i = 0; i < 7; i++) {
    const x = Math.floor(hash(i * 3 + 1) * (TILE - 4)), y = Math.floor(hash(i * 3 + 2) * (TILE - 3));
    g.fillStyle = ground.dark; g.fillRect(x, y + 1, 4, 2); g.fillRect(x + 1, y, 2, 4);
    g.fillStyle = ground.stone; g.fillRect(x + 1, y + 1, 2, 2);
  }
  return cv;
}

const patterns = new WeakMap();
function dirtPattern(ctx, ground) {
  let p = patterns.get(ground);
  if (!p) { p = ctx.createPattern(buildDirt(ground), 'repeat'); patterns.set(ground, p); }
  return p;
}

const tops = new Float32Array(384);

export function drawGround(ctx, run, pal, view) {
  const { W, H, camPxX, camPxY } = view;
  const { ground, grass } = pal;
  tops.fill(Infinity);

  // Screen y of the surface in every column (min over all ground lines).
  for (const line of run.terrain.polylines) {
    if (line.kind !== 'ground') continue;
    if (line[line.length - 1].x * PX < camPxX - W / 2 || line[0].x * PX > camPxX + W / 2) continue;
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1];
      if (b.x <= a.x) continue;
      const c0 = Math.max(0, Math.ceil(a.x * PX - camPxX + W / 2 - 0.5));
      const c1 = Math.min(W - 1, Math.floor(b.x * PX - camPxX + W / 2 - 0.5));
      for (let c = c0; c <= c1; c++) {
        const wx = (camPxX + c + 0.5 - W / 2) / PX;
        const y = Math.round(H / 2 - (a.y + (b.y - a.y) * (wx - a.x) / (b.x - a.x)) * PX + camPxY);
        if (y < tops[c]) tops[c] = y;
      }
    }
  }

  // Beyond the start and end walls the ground is a solid dirt cliff.
  const lines = run.terrain.polylines.filter(l => l.kind === 'ground');
  const first = lines[0], last = lines[lines.length - 1];
  for (let c = 0; c < W; c++) {
    const wx = (camPxX + c + 0.5 - W / 2) / PX;
    if (wx < first[0].x || wx > last[last.length - 1].x) tops[c] = -10; // just above the screen
  }

  const pat = dirtPattern(ctx, ground);
  pat.setTransform?.(new DOMMatrix().translate(W / 2 - camPxX, H / 2 + camPxY));
  ctx.fillStyle = pat;
  for (let c = 0; c < W; c++) if (tops[c] < H) ctx.fillRect(c, tops[c] + 3, 1, H - tops[c]);

  // Cliff faces next to pits and risers, then the grass band.
  ctx.fillStyle = ground.dark;
  for (let c = 0; c < W; c++) {
    const t = tops[c];
    if (t >= H) continue;
    if (tops[c - 1] - t > 3 || tops[c + 1] - t > 3 || (c > 0 && tops[c - 1] === Infinity) || (c < W - 1 && tops[c + 1] === Infinity)) {
      ctx.fillRect(c, t + 3, 1, H);
    }
  }
  const rows = [[0, grass.top], [1, grass.mid], [2, grass.mid], [3, grass.edge]];
  for (const [dy, color] of rows) {
    ctx.fillStyle = color;
    for (let c = 0; c < W; c++) {
      const t = tops[c];
      if (t >= H || (dy === 3 && hash(camPxX + c) > 0.55)) continue;
      ctx.fillRect(c, t + dy, 1, 1);
    }
  }
  ctx.fillStyle = grass.top; // tufts
  for (let c = 0; c < W; c++) if (tops[c] < H && hash(camPxX + c + 9000) < 0.18) ctx.fillRect(c, tops[c] - 1, 1, 1);
}

export function drawLoops(ctx, run, pal, view) {
  const { W, H, camPxX, camPxY } = view;
  const sx = x => Math.round(x * PX) - camPxX + W / 2;
  const sy = y => Math.round(H / 2 - y * PX + camPxY);
  const { ground, grass } = pal;

  // Support posts under the sides of each loop.
  for (const l of run.terrain.loops) {
    if (Math.abs(l.x * PX - camPxX) > W / 2 + (l.r + 2) * PX) continue;
    for (const side of [-1, 1]) {
      const px = l.x + side * (l.r + BAND / 2), gy = groundAt(run.terrain, px).y;
      if (gy === -Infinity) continue;
      const x = sx(px) - 6, top = sy(l.y), bottom = sy(gy);
      ctx.fillStyle = ground.dark; ctx.fillRect(x, top, 12, bottom - top + 2);
      ctx.fillStyle = ground.fill; ctx.fillRect(x + 2, top, 8, bottom - top + 2);
      ctx.fillStyle = ground.light; ctx.fillRect(x + 2, top, 2, bottom - top + 2);
      ctx.fillStyle = ground.dark;
      for (let y = top + 10; y < bottom; y += 14) ctx.fillRect(x + 2, y, 8, 2);
    }
  }

  ctx.fillStyle = dirtPattern(ctx, ground);
  ctx.strokeStyle = ground.dark;
  ctx.lineWidth = 1;
  for (const line of run.terrain.polylines) {
    if (line.kind !== 'loop') continue;
    const l = run.terrain.loops.find(k => Math.abs(Math.hypot(line[0].x - k.x, line[0].y - k.y) - k.r) < 1e-3);
    if (!l || Math.abs(l.x * PX - camPxX) > W / 2 + (l.r + 2) * PX) continue;
    ctx.beginPath();
    line.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y))));
    for (let i = line.length - 1; i >= 0; i--) {
      const p = line[i], d = Math.hypot(p.x - l.x, p.y - l.y);
      const k = (d + BAND) / d;
      ctx.lineTo(sx(l.x + (p.x - l.x) * k), sy(l.y + (p.y - l.y) * k));
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();   // riding surface on the inside
    line.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y))));
    ctx.strokeStyle = grass.mid; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = ground.dark; ctx.lineWidth = 1;
  }
}
