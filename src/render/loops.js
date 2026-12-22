// 360° loops in pseudo-3D: a ribbon of road, seen at an angle, that winds like a corkscrew. The car
// enters on the near lane (depth 0), goes round while the lane moves away from the viewer, comes out
// on the far lane (depth 1) and steers back. Depth is shown by shifting things along SLANT.
//
// Only the picture is three-dimensional: the physics stays flat, so everything that rides on a loop
// (the car, its dust, coins) is drawn shifted by `loopDepth` / `coinShift`.

import { groundAt } from '../game/terrain.js';
import { makeCanvas } from './sprites.js';
import { bayer, hexRgb, mod, noise } from './pixels.js';
import { hash } from './hash.js';

const PX = 16;
const SLANT = { x: 23, y: -14 };   // px on the screen from the near lane to the far one (a 3.5 m loop)
const HALF = 0.4;                  // half the width of the road, in lanes
const THICK = 5;                   // thickness of the slab (px)
const RAMP = { min: 2.5, max: 6 }; // m of road on the ground before and after the loop
const CAR_HALF = 0.12;             // only what is this much nearer than the car (in lanes) covers it
const HUG = 0.2;                   // lanes the car keeps to the near edge halfway round, where that edge would hide its wheels

// Colours from dark to light. road: the running surface · under: the outside of the ribbon
// rim: the edge facing the viewer · mark: painted lines · kind: see PATTERNS · lamp: lights on the rim
const STYLES = {
  country: { kind: 'planks', road: ['#6a4426', '#8a5a30', '#aa7440', '#c89458', '#e0b478'], under: ['#4a2e1c', '#64401f', '#7e5430', '#98683c', '#b4844e'], rim: ['#8c2f28', '#c0453a', '#e8705a'], mark: '#f4e4c0', post: ['#4a2e1c', '#7e5430', '#a87848'] },
  desert: { kind: 'blocks', road: ['#a06a3c', '#bc8450', '#d49e64', '#e8ba80', '#f8d8a0'], under: ['#7a4a2c', '#965e38', '#b07448', '#c88c58', '#e0a870'], rim: ['#a4683c', '#cc9058', '#f0c488'], mark: '#3c8c94', post: ['#7a4a2c', '#b07448', '#dca46c'] },
  snow: { kind: 'ice', road: ['#4c8cc4', '#6cacdc', '#90c8ec', '#b8e2f8', '#e4f8ff'], under: ['#34689c', '#4880b4', '#609ccc', '#80b8e0', '#a8d8f4'], rim: ['#7cb4dc', '#c0e4f8', '#ffffff'], mark: '#ffffff', post: ['#34689c', '#609ccc', '#a8d8f4'] },
  city: { kind: 'asphalt', road: ['#2a2e3a', '#3a3f4c', '#4a505e', '#5c6270', '#727886'], under: ['#4c1c2c', '#6c2838', '#8c3440', '#ac444c', '#cc5c5c'], rim: ['#7c2c38', '#b8404a', '#e87870'], mark: '#f2d04a', post: ['#28304a', '#465070', '#6c789c'], lamp: '#ffe2a0' },
  moon: { kind: 'panels', road: ['#4c5478', '#687094', '#8890b0', '#a8b0cc', '#ccd4e8'], under: ['#343a5c', '#4a5074', '#646c90', '#8088ac', '#a0a8c8'], rim: ['#7880a4', '#c0c8e0', '#ffffff'], mark: '#7ae8ff', post: ['#383c60', '#646c90', '#a0a8c8'], lamp: '#7ae8ff' },
  volcano: { kind: 'basalt', road: ['#2a2024', '#3c3034', '#504246', '#66565a', '#80706e'], under: ['#1c1418', '#2a2024', '#3a2e32', '#4c3e42', '#625254'], rim: ['#342428', '#5c484a', '#8c7470'], mark: '#ff7a28', post: ['#1c1418', '#3a2e32', '#625254'], lamp: '#ff9a40' },
};

const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// Texture of the running surface: (s = px along the road, w = −1 near … 1 far edge) → steps
// brighter (+) or darker (−), or 'mark'.
const PATTERNS = {
  planks: (s, w) => (mod(s, 7) < 1 ? -1.6 : Math.abs(Math.abs(w) - 0.62) < 0.05 && Math.abs(mod(s, 7) - 3.5) < 0.6 ? -1.6 : (hash(Math.floor(s / 7) + 90) - 0.5) * 1.1),
  blocks: (s, w) => { const row = w < -0.3 ? 0 : w < 0.35 ? 1 : 2, u = mod(s + row * 6, 15); return u < 1 || Math.abs(w + 0.3) < 0.05 || Math.abs(w - 0.35) < 0.05 ? -1.5 : (hash(Math.floor((s + row * 6) / 15) * 7 + row) - 0.5) * 1.2; },
  ice: (s, w) => (mod(s + w * 9, 23) < 2 ? 1.4 : mod(s - w * 5, 37) < 1 ? -1 : (noise(s, w * 9, 5, 7) - 0.5) * 1.2),
  asphalt: (s, w) => (Math.abs(w) < 0.09 && mod(s, 16) < 8 ? 'mark' : (hash(Math.floor(s) * 31 + Math.floor(w * 20) * 7) - 0.5) * 0.9),
  panels: (s, w) => { const u = mod(s, 24) - 12 + Math.abs(w) * 9; return Math.abs(u) < 1.6 && Math.abs(w) < 0.6 ? 'mark' : mod(s, 24) < 1 ? -1.6 : 0; },
  basalt: (s, w) => { const v = noise(s, w * 12, 9, 40); return Math.abs(v - 0.5) < 0.025 ? 'mark' : Math.abs(v - 0.5) < 0.06 ? -1.4 : (hash(Math.floor(s / 5) + Math.floor(w * 3) * 57) - 0.5); },
};

// ── the picture of one loop ───────────────────────────────
// Drawn pixel by pixel into a colour and a depth buffer; the nearest surface wins. The origin is the
// point where the loop touches the ground. r: riding radius, before/after: road on the ground (px).
function buildLoop({ r, before, after, slant }, style, sunDir) {
  const left = Math.ceil(Math.max(r + THICK, before) + slant.x * HALF) + 24, right = Math.ceil(Math.max(r + THICK, after) + slant.x * (1 + HALF)) + 24;
  const up = Math.ceil(2 * r + THICK - slant.y * 1.5) + 4, down = Math.ceil(-slant.y * HALF) + THICK + 3;
  const w = left + right, h = up + down, color = new Uint8ClampedArray(w * h * 4), depth = new Float32Array(w * h).fill(Infinity);
  const plot = (x, y, z, c) => {
    const px = Math.floor(x) + left, py = Math.floor(y) + up;
    if (px < 0 || py < 0 || px >= w || py >= h) return;
    const i = py * w + px;
    if (z >= depth[i]) return;
    depth[i] = z;
    color[4 * i] = c[0]; color[4 * i + 1] = c[1]; color[4 * i + 2] = c[2]; color[4 * i + 3] = 255;
  };
  const ramp = list => list.map(hexRgb), road = ramp(style.road), under = ramp(style.under), rim = ramp(style.rim), post = ramp(style.post);
  const mark = hexRgb(style.mark), lamp = style.lamp && hexRgb(style.lamp), pattern = PATTERNS[style.kind], ink = [26, 20, 35];
  // Tone of a surface facing (nx, ny; y down) in light from above on the sun's side.
  const tone = (list, nx, ny, x, y, extra = 0) => {
    const light = (nx * sunDir * 0.5 - ny * 0.87 + 1) / 2;
    const k = light * (list.length - 1) + extra + bayer(Math.floor(x) & 3, Math.floor(y) & 3) - 0.5;
    return list[Math.max(0, Math.min(list.length - 1, Math.round(k)))];
  };

  // Posts behind the ring: stone or steel columns with a head and a foot.
  for (const side of [-1, 1]) {
    const foot = side * (r + 20), head = side * r * 0.9, top = -(r * 1.35), shift = (side < 0 ? 1 : 0.2) + HALF;
    for (let y = top; y <= 0; y += 0.5) {
      const cx = head + (foot - head) * (y - top) / -top + slant.x * shift * 0.6, wide = y > -4 ? 7 : 4;
      for (let dx = -wide; dx <= wide; dx += 0.5) {
        const edge = Math.abs(dx) > wide - 1, joint = mod(y, 18) < 1.2;
        plot(cx + dx, y, 9, edge ? ink : joint ? post[0] : post[dx * sunDir > wide * 0.35 ? 2 : dx * sunDir < -wide * 0.3 ? 0 : 1]);
      }
    }
  }

  // The ribbon: samples along the road, across its width, and down its near edge.
  const across = 0.45 / (HALF * Math.hypot(slant.x, slant.y));
  const slice = (x, y, nx, ny, z, s, flat) => {           // (nx, ny): outward normal, away from the driver
    for (let k = -1; k <= 1; k += across) {
      const d = z + HALF * k, sx = x + slant.x * d, sy = y + slant.y * d, edge = Math.abs(k) > 0.86;
      const p = edge ? null : pattern(s, k);
      plot(sx, sy, d, edge ? tone(rim, -nx, -ny, sx, sy) : p === 'mark' ? mark : tone(road, -nx, -ny, sx, sy, p));
      if (flat) continue;
      const beam = Math.abs(k) > 0.8 || Math.abs(k) < 0.12, rib = mod(s, 16) < 3;   // girders on the outside
      const ux = sx + nx * THICK, uy = sy + ny * THICK;
      plot(ux, uy, d, Math.abs(k) > 0.93 ? ink : tone(under, nx, ny, ux, uy, beam || rib ? 0.9 : -0.9));
    }
    const d = z - HALF, ex = x + slant.x * d, ey = y + slant.y * d;
    for (let q = 0; q <= THICK; q += 0.5) {
      const light = lamp && mod(s, 32) < 2.5 && q > 1 && q < 4;
      plot(ex + nx * q, ey + ny * q, d - 0.001, q > THICK - 1 ? ink : light ? lamp : q < 1 ? rim[2] : mod(s, 16) < 1 ? rim[0] : rim[1]);
    }
  };
  for (let t = -before; t < 0; t += 0.45) slice(t, 0, 0, 1, 0, t, true);
  const turn = 2 * Math.PI * r;
  for (let s = 0; s <= turn; s += 0.45 * r / (r + THICK)) {
    const a = s / r;                                       // 0 at the bottom, a quarter turn at the right
    slice(r * Math.sin(a), -r + r * Math.cos(a), Math.sin(a), Math.cos(a), smooth(s / turn), s, false);
  }
  for (let t = 0; t <= after; t += 0.45) slice(t, 0, 0, 1, 1 - smooth(t / after), turn + t, true);

  const canvas = makeCanvas(w, h), g = canvas.getContext('2d');
  g.putImageData(new ImageData(color, w, h), 0, 0);
  return { canvas, color, depth, w, h, left, up };
}

// ── loops of a level ──────────────────────────────────────
const levels = new WeakMap();    // terrain → [{ loop, r, before, after, slant }]
function shapesOf(terrain) {
  let list = levels.get(terrain);
  if (list) return list;
  // Road on the ground reaches as far as the ground is level.
  const level = (l, dir) => {
    const y = groundAt(terrain, l.x).y;
    let d = RAMP.min;
    while (d < Math.min(RAMP.max, l.r + 1) && Math.abs(groundAt(terrain, l.x + dir * (d + 0.5)).y - y) < 0.02) d += 0.5;
    return Math.round(d * PX);
  };
  list = terrain.loops.map(l => {
    const grow = Math.min(1.5, 1 + (l.r / 3.5 - 1) * 0.25);
    return { loop: l, r: Math.round(l.r * PX), before: level(l, -1), after: level(l, 1), slant: { x: SLANT.x * grow, y: SLANT.y * grow } };
  });
  levels.set(terrain, list);
  return list;
}

const pictures = new Map();
const keyOf = (shape, scene) => `${scene} ${shape.r} ${shape.before} ${shape.after}`;
function pictureOf(shape, scene, sunDir) {
  const key = keyOf(shape, scene);
  if (!pictures.has(key)) pictures.set(key, buildLoop(shape, STYLES[scene], sunDir));
  return pictures.get(key);
}

// How deep (0..1) the car's line is at (x, y) metres in a loop, by its angle round the centre.
function depthAt(l, x, y) {
  const d = smooth(mod(Math.atan2(y - l.y, x - l.x) / (2 * Math.PI) + 0.25, 1));
  return d - HUG * 4 * d * (1 - d);
}

const TOP = 0.5 - HUG;           // depth of that line at the top

// The loop a car is on and its depth there: { depth, slant }, or null in the open.
export function loopDepth(run) {
  const c = run.car.chassis;
  for (const { loop: l, after, slant } of shapesOf(run.terrain)) {
    const dx = c.x - l.x;
    if (Math.abs(dx) > l.r + 1) continue;
    let depth = 0;                                          // on the way in
    if (!l.passedTop) { if (dx > 0) depth = Math.min(TOP, depthAt(l, c.x, c.y)); else if (c.y > l.y) depth = TOP; }
    else if (dx > 0 && c.y < l.y) depth = 1 - smooth(dx * PX / after);   // on the way out
    else depth = depthAt(l, c.x, c.y);
    return { depth, slant };
  }
  return null;
}

// Screen shift (px) of a coin that hangs in a loop, so the car meets it where it is drawn.
const LOW = 1.6;   // m: coins this near the ground belong to the road before or after the loop
export function coinShift(terrain, coin) {
  if (coin.shift) return coin.shift;
  let shift = { x: 0, y: 0 };
  for (const { loop: l, slant } of shapesOf(terrain)) {
    if (Math.hypot(coin.x - l.x, coin.y - l.y) > l.r || coin.y < l.y - l.r + LOW) continue;
    const d = depthAt(l, coin.x, coin.y);
    shift = { x: Math.round(slant.x * d), y: Math.round(slant.y * d) };
  }
  return (coin.shift = shift);
}

const sunSide = (pal, view) => ((pal.sun?.x ?? 0) < view.W / 2 ? -1 : 1);

export function drawLoops(ctx, run, pal, view) {
  // Building a picture takes a few hundredths of a second: one per frame from the start of the level
  // on, so they are all ready long before the car gets there.
  const waiting = shapesOf(run.terrain).find(s => !pictures.has(keyOf(s, pal.scene)));
  if (waiting) pictureOf(waiting, pal.scene, sunSide(pal, view));
  for (const shape of shapesOf(run.terrain)) {
    const { loop: l } = shape, x = view.sx(l.x), y = view.sy(l.y - l.r), reach = (l.r + 8) * PX;
    if (x + reach < 0 || x - reach > view.W || y < 0 || y - 2 * reach > view.H) continue;
    const p = pictureOf(shape, pal.scene, sunSide(pal, view));
    ctx.drawImage(p.canvas, x - p.left, y - p.up);
  }
}

// After the car: redraws the parts of the loop that are nearer than the car, around the car only.
const PATCH = 112;
let patch = null;
export function drawLoopFront(ctx, run, pal, view, carX, carY, depth) {
  for (const shape of shapesOf(run.terrain)) {
    const { loop: l } = shape;
    if (Math.abs(run.car.chassis.x - l.x) > l.r + 8) continue;
    const p = pictureOf(shape, pal.scene, sunSide(pal, view)), limit = depth - CAR_HALF;
    const ox = view.sx(l.x) - p.left, oy = view.sy(l.y - l.r) - p.up, x0 = Math.round(carX) - PATCH / 2, y0 = Math.round(carY) - PATCH / 2;
    patch ??= { canvas: makeCanvas(PATCH, PATCH), img: new ImageData(PATCH, PATCH) };
    const out = new Uint32Array(patch.img.data.buffer), from = new Uint32Array(p.color.buffer);
    out.fill(0);
    for (let y = 0; y < PATCH; y++) {
      const py = y0 + y - oy;
      if (py < 0 || py >= p.h) continue;
      for (let x = Math.max(0, ox - x0); x < PATCH && x0 + x - ox < p.w; x++) {
        const i = py * p.w + x0 + x - ox;
        if (p.depth[i] < limit) out[y * PATCH + x] = from[i];
      }
    }
    patch.canvas.getContext('2d').putImageData(patch.img, 0, 0);
    ctx.drawImage(patch.canvas, x0, y0);
  }
}
