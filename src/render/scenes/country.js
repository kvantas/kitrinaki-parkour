// World 1, Εξοχή: blue mountains, a patchwork of fields with a village and a windmill, a farm fence.
// See parallax.js for what a scene is made of.

import { TAU, W, bayer, blob, clamp01, hexRgb, mixHex, mixRgb, mod, rect } from '../pixels.js';
import { hash } from '../hash.js';

const LEAF = ['#1f5a38', '#2f7a40', '#4c9c48', '#7cc05a'];
const CYPRESS = ['#1a4c38', '#256144', '#3a7c4c'];
const wave = (x, P, k, ph) => Math.sin(TAU * k * x / P + ph);

// ── far: a pale snowy range behind a lower, darker one ────
const peaks = (x, P) => {
  const r = (k, ph) => Math.abs(Math.sin(TAU * k * x / P + ph));
  return 24 + 0.62 * 48 * r(2, 0.6) + 0.26 * 48 * r(5, 2.1) + 0.12 * 48 * r(11, 0.9);
};
const foothills = (x, P) => 66 + 7 * wave(x, P, 2, 0.4) + 5 * wave(x, P, 5, 2.2) + 2 * wave(x, P, 13, 1);

function paintFar(k) {
  const { P, pal, sunDir } = k, sky = hexRgb(pal.sky[1]), snow = hexRgb(pal.caps);
  const rock = mixRgb(hexRgb(pal.far.fill), sky, 0.25), lit = mixRgb(hexRgb(pal.far.top), sky, 0.2), dark = mixRgb(rock, [40, 70, 130], 0.2);
  const hill = [96, 146, 168], hillLit = [122, 170, 178], hillDark = [80, 128, 156];
  const top = x => Math.round(peaks(mod(x, P), P)), front = x => Math.round(foothills(mod(x, P), P));
  k.pixels((x, y) => {
    const f = front(x);
    if (y >= f) {
      const slope = (front(x + 3) - front(x - 3)) * sunDir, dy = y - f;
      const c = dy < 1 ? hillLit : dy < 7 + 2 * wave(x, P, 21, 0) && slope > 0 ? hillLit : slope < -2 && dy < 9 ? hillDark : hill;
      return bayer(x, y) < clamp01((y - 76) / 30) * 0.8 ? mixRgb(c, sky, 0.35) : c;
    }
    const t = top(x), dy = y - t;
    if (dy < 0) return null;
    // Faces lean with depth: the slope is read further along the ridge the lower the pixel is.
    const at = x - Math.round(dy * 0.35 * sunDir), slope = (top(at + 3) - top(at - 3)) * sunDir;
    const face = slope > 1 ? lit : slope < -1 ? dark : rock;
    const snowLine = 40 + 3 * wave(x, P, 29, 0) + 3 * wave(x, P, 47, 2);
    if (y < snowLine) return slope < -1 ? mixRgb(snow, dark, 0.35) : snow;
    return bayer(x, y) < clamp01((y - 44) / 34) * 0.75 ? mixRgb(face, sky, 0.45) : face;
  });
}

// ── middle: fields, trees, village, windmill ──────────────
const fields = (x, P) => 42 + 9 * wave(x, P, 2, 1) + 5 * wave(x, P, 3, 3.4) + 2 * wave(x, P, 7, 0.5);
const MILL = 150, VILLAGE = 520;

function paintMid(k) {
  const { g, P, pal, sunDir } = k, base = hexRgb(pal.mid.fill), haze = hexRgb(pal.sky[1]);
  const crops = [base, [116, 184, 104], [158, 190, 98], [206, 196, 110], [82, 156, 100]];
  const ys = Array.from({ length: P }, (_, x) => Math.round(fields(x, P)));
  const N = P / 64;
  k.pixels((x, y) => {
    const dy = y - ys[x];
    if (dy < 0) return null;
    if (dy === 0) return hexRgb(pal.mid.top);
    // Patchwork: slanted plots in three rows that grow towards the viewer.
    const row = dy < 9 ? 0 : dy < 22 ? 1 : 2, u = x + dy * (row % 2 ? 0.8 : -0.7) + row * 23;
    const cell = mod(Math.floor(u / 64), N), id = cell * 7 + row * 101, edge = mod(u, 64);
    if (edge < 1 || dy === 9 || dy === 22) return mixRgb(base, [30, 80, 60], 0.45);    // hedges
    let c = crops[Math.floor(hash(id + 5) * crops.length)];
    if (hash(id + 9) > 0.45 && mod(Math.floor(u + dy * 0.6), row + 3) === 0) c = mixRgb(c, [40, 90, 50], 0.22);   // furrows
    if (dy < 4 && bayer(x, y) < 0.5) c = mixRgb(c, hexRgb(pal.mid.top), 0.5);
    return row === 0 ? mixRgb(c, haze, 0.12) : c;
  });

  const things = [];   // drawn from the back (small y) to the front
  const at = (x, down, draw) => things.push({ x: mod(x, P), y: ys[mod(x, P)] + down, draw });
  const woods = [[20, 3], [86, 4], [232, 3], [300, 5], [372, 2], [430, 3], [628, 4], [700, 3]];
  woods.forEach(([x, n], w) => {
    let px = x;
    for (let i = 0; i < n; i++) {
      const s = w * 17 + i;
      at(px, 2 + Math.floor(hash(s + 60) * 18), hash(s + 61) > 0.72 ? cypress : tree);
      px += 11 + Math.floor(hash(s + 62) * 7);
    }
  });
  for (let i = 0; i < 5; i++) at(VILLAGE + 74 + i * 7, 8, cypress);
  at(MILL, 2, millTower);
  [[-34, 5, 0], [-16, 3, 1], [30, 4, 2], [48, 7, 3], [-2, 14, 4], [22, 16, 5]].forEach(([dx, d, i]) =>
    at(VILLAGE + dx, d, (g2, x, y) => house(g2, x, y, i, sunDir)));
  at(VILLAGE + 8, 4, church);
  things.sort((a, b) => a.y - b.y);
  for (const o of things) k.wrap(() => o.draw(g, o.x, o.y, sunDir, Math.floor(hash(o.x) * 1e6)));
  k.mill = { x: MILL, y: ys[MILL] + 2 - 21 };
  k.smoke = { x: VILLAGE - 11, y: ys[VILLAGE - 16] + 3 - 14 };
}

function tree(g, x, y, sunDir, seed) {
  const r = 4 + Math.floor(hash(seed + 1) * 3), w = hash(seed + 2) > 0.5 ? 1 : -1;
  rect(g, '#5c4028', x - 1, y - 5, 2, 5); rect(g, '#7c5a38', x - (sunDir > 0 ? 0 : 1), y - 5, 1, 4);
  blob(g, [[x - w * 3, y - 6 - r * 0.6, r - 1], [x + w * 3, y - 6 - r * 0.4, r - 1], [x, y - 7 - r, r]], LEAF, sunDir);
}
function cypress(g, x, y, sunDir, seed) {
  const h = 15 + Math.floor(hash(seed + 3) * 7);
  rect(g, '#5c4028', x, y - 2, 1, 2);
  for (let i = 0; i < h; i++) {
    const hw = Math.round(2.4 * Math.sin(Math.PI * Math.pow((i + 1) / (h + 1), 1.5)) + 0.2);
    for (let dx = -hw; dx <= hw; dx++) rect(g, CYPRESS[clampTone(1 + dx * sunDir * 0.6 + bayer(x + dx, i) - 0.5)], x + dx, y - 1 - h + i);
  }
}
const clampTone = v => Math.max(0, Math.min(CYPRESS.length - 1, Math.round(v)));

const WALL = ['#d4d8e4', '#f8f6ee'], ROOF = ['#a84e38', '#d0704a'], BLUE = ['#2c5ca0', '#4a86d0', '#9cc8f4'];
function house(g, x, y, i, sunDir) {
  const w = 10 + (i * 5) % 5, h = 6 + (i % 3), l = x - (w >> 1), side = sunDir > 0 ? l : l + w - 3;
  rect(g, WALL[1], l, y - h, w, h); rect(g, WALL[0], side, y - h, 3, h);
  for (let r = 0; r < 4; r++) rect(g, ROOF[r < 2 ? 1 : 0], l - 1 + r, y - h - 1 - r, w + 2 - 2 * r, 1);
  rect(g, BLUE[0], l + 2, y - h + 2, 2, 2); rect(g, i % 2 ? BLUE[0] : '#7a4a30', l + w - 5, y - 4, 2, 4);
  if (i === 1) { rect(g, WALL[0], x + 4, y - h - 6, 2, 4); rect(g, ROOF[0], x + 4, y - h - 6, 2, 1); }   // chimney
}
function church(g, x, y, sunDir) {
  const l = x - 9;
  rect(g, WALL[1], l, y - 10, 18, 10); rect(g, WALL[0], sunDir > 0 ? l : l + 14, y - 10, 4, 10);
  rect(g, '#ffffff', l - 1, y - 11, 20, 1);
  rect(g, WALL[1], x - 4, y - 14, 9, 3); rect(g, WALL[0], sunDir > 0 ? x - 4 : x + 3, y - 14, 2, 3);
  for (let r = 0; r < 5; r++) {                                      // blue dome
    const hw = [4, 4, 4, 3, 1][r];
    rect(g, BLUE[1], x - hw, y - 15 - r, 2 * hw + 1, 1); rect(g, BLUE[0], sunDir > 0 ? x - hw : x + hw - 1, y - 15 - r, 2, 1);
  }
  rect(g, BLUE[2], x + 2 * sunDir, y - 18, 1, 2);
  rect(g, '#fff4c0', x, y - 23, 1, 4); rect(g, '#fff4c0', x - 1, y - 22, 3, 1);
  rect(g, WALL[1], x + 11, y - 19, 6, 19); rect(g, WALL[0], sunDir > 0 ? x + 11 : x + 15, y - 19, 2, 19);   // bell tower
  rect(g, '#5a6c90', x + 13, y - 16, 2, 4); rect(g, '#e0b040', x + 13, y - 14, 2, 1); rect(g, BLUE[1], x + 11, y - 20, 6, 1); rect(g, BLUE[1], x + 12, y - 21, 4, 1);
  rect(g, BLUE[0], x - 1, y - 6, 3, 6); rect(g, BLUE[0], x - 6, y - 6, 2, 3); rect(g, BLUE[0], x + 5, y - 6, 2, 3);
}
function millTower(g, x, y, sunDir) {
  for (let r = 0; r < 18; r++) {
    const hw = 7 - Math.floor(r / 9);
    rect(g, WALL[1], x - hw, y - 1 - r, 2 * hw + 1, 1);
    rect(g, WALL[0], sunDir > 0 ? x - hw : x + hw - 4, y - 1 - r, 5, 1);
  }
  for (let r = 0; r < 7; r++) { rect(g, r % 2 ? '#a07c4c' : '#8a6840', x - 7 + r, y - 19 - r, 15 - 2 * r, 1); }
  rect(g, '#5c4028', x - 1, y - 6, 3, 6); rect(g, BLUE[0], x + 2, y - 13, 2, 2);
}

function liveMid(ctx, k, x0, y0, t) {
  // Windmill sails: eight spokes, each with a small triangular cloth.
  const mx = x0 + k.mill.x, my = y0 + k.mill.y;
  if (mx > -14 && mx < W + 14) for (let i = 0; i < 8; i++) {
    const a = t * 0.5 + i * TAU / 8, c = Math.cos(a), s = Math.sin(a);
    for (let r = 1; r <= 12; r++) {
      rect(ctx, '#6a4a30', Math.round(mx + c * r), Math.round(my + s * r));
      if (r > 3) for (let q = 1; q <= (r - 2) / 3; q++) rect(ctx, '#ffffff', Math.round(mx + c * r - s * q), Math.round(my + s * r + c * q));
    }
  }
  const sx = x0 + k.smoke.x, sy = y0 + k.smoke.y;                    // chimney smoke
  if (sx > -20 && sx < W) for (let i = 0; i < 5; i++) {
    const f = (t * 0.22 + i / 5) % 1, s = f > 0.45 ? 2 : 1;
    ctx.globalAlpha = f < 0.5 ? 0.8 : 0.45;
    rect(ctx, '#eef2f8', Math.round(sx + f * 9 + Math.sin(f * 7 + i)), Math.round(sy - f * 15), s, s);
  }
  ctx.globalAlpha = 1;
}

// ── near: meadow with a fence, bushes, hay and sunflowers ─
const meadow = (x, P) => 24 + 2.5 * wave(x, P, 2, 2) + 1.4 * wave(x, P, 5, 0.3);

function paintNear(k) {
  const { g, P, pal, sunDir } = k, fill = hexRgb(pal.near.fill), top = hexRgb(pal.near.top), deep = [22, 58, 44];
  const ys = Array.from({ length: P }, (_, x) => Math.round(meadow(x, P)));
  k.pixels((x, y) => {
    const dy = y - ys[x];
    if (dy < 0) return null;
    let c = dy < 2 || (dy < 7 && bayer(x, y) < 0.6 - dy * 0.07) ? top : fill;
    const tuft = hash(Math.floor(x / 3) * 131 + Math.floor(y / 4) * 977);
    if (dy > 4 && tuft < 0.07 && (x + y) % 3 === 0) c = top; else if (dy > 4 && tuft > 0.9 && (x + y) % 2) c = mixRgb(fill, deep, 0.25);
    const depth = clamp01((dy - 26) / 80) * 3, step = Math.floor(depth) + (depth % 1 > bayer(x, y) ? 1 : 0);   // pits get darker downwards
    return step ? mixRgb(c, deep, step * 0.22) : c;
  });
  const put = (x, draw) => k.wrap(() => draw(x, ys[mod(x, P)]));
  const bush = (x, r, seed) => put(x, (px, y) => blob(g, [[px - r, y - r * 0.3, r * 0.8], [px + r, y - r * 0.2, r * 0.7], [px, y - r * 0.7, r]], hash(seed) > 0.5 ? LEAF : ['#2a6a34', '#3c8a3c', '#5cae48'], sunDir));
  [[36, 5], [170, 7], [186, 4], [340, 5], [452, 7], [470, 5], [590, 5]].forEach(([x, r], i) => bush(x, r, i + 40));
  // Fence in stretches, with posts that stand upright and rails that follow the ground gently.
  for (const [a, b] of [[60, 148], [212, 300], [348, 430], [496, 572]]) k.wrap(() => {
    for (let x = a; x < b; x++) for (const h of [9, 5]) {
      const y = Math.round(ys[a] + (ys[b] - ys[a]) * (x - a) / (b - a)) - h;
      rect(g, '#d4b07a', x, y); rect(g, '#9a7444', x, y + 1);
    }
    for (let x = a; x <= b; x += 11) { rect(g, '#b48c56', x - 1, ys[x] - 12, 3, 14); rect(g, '#7c5a34', x + (sunDir > 0 ? -1 : 1), ys[x] - 12, 1, 14); rect(g, '#e4c48e', x - 1, ys[x] - 12, 3, 1); }
  });
  for (const [dx, dy] of [[0, 0], [15, 0], [7, 7]]) put(314, (px, y) => {   // stacked straw bales (square: round ones look like coins)
    const x = px + dx, by = y - dy;
    rect(g, '#b8a068', x, by - 7, 14, 7); rect(g, '#d4c088', x, by - 7, 14, 1); rect(g, '#988050', sunDir > 0 ? x : x + 11, by - 6, 3, 6);
    rect(g, '#80683c', x + 4, by - 7, 1, 7); rect(g, '#80683c', x + 9, by - 7, 1, 7);
  });
  for (let i = 0; i < 9; i++) put(602 + i * 5, (px, y) => {          // sunflowers
    const h = 9 + (i * 3) % 4;
    rect(g, '#3a7a34', px, y - h, 1, h + 1); rect(g, '#4c9c48', px + 1, y - h + 4, 2, 1);
    rect(g, '#d8b040', px - 1, y - h - 2, 3, 3); rect(g, '#6a4020', px, y - h - 1);
  });
  for (let i = 0; i < 46; i++) {                                    // meadow flowers in drifts
    const x = Math.floor((Math.floor(i / 8) * 113 + hash(i + 300) * 40) % P);
    put(x, (px, y) => rect(g, ['#ffffff', '#f4d860', '#f08098'][Math.floor(i / 8) % 3], px, y + 2 + Math.floor(hash(i + 340) * 9)));
  }
}

// ── sky life: a flock of birds and a hot-air balloon ──────
function sky(ctx, t, camPx) {
  const lap = Math.floor(t / 24), p = t - lap * 24;
  const bx = W + 20 - p * 30, by = 34 + hash(lap + 7) * 30;
  if (bx > -60) for (let i = 0; i < 5; i++) {
    const x = Math.round(bx + Math.abs(i - 2) * 8), y = Math.round(by + (i - 2) * 5 + Math.sin(t * 1.3 + i));
    const up = Math.sin(t * 9 + i * 1.9) > 0 ? -1 : 1;
    rect(ctx, '#3c4c6c', x, y, 2, 1); rect(ctx, '#3c4c6c', x - 1, y + up); rect(ctx, '#3c4c6c', x + 2, y + up);
  }
  const x = Math.round(mod(560 - camPx * 0.03 - t * 1.2, 900) - 40), y = Math.round(54 + 3 * Math.sin(t * 0.4));
  if (x < -14 || x > W + 14) return;
  for (let dy = -9; dy <= 8; dy++) {
    const hw = dy < 0 ? Math.round(Math.sqrt(81 - dy * dy)) : Math.round(9 - dy * 0.85);
    for (let dx = -hw; dx <= hw; dx++) {
      const band = Math.floor((dx / (hw + 0.5) + 1) * 2.5);
      rect(ctx, dx < -hw * 0.6 ? (band % 2 ? '#c8a8b0' : '#b85868') : band % 2 ? '#f8ecd8' : '#e07880', x + dx, y + dy);
    }
  }
  rect(ctx, '#8a7060', x - 2, y + 9, 1, 3); rect(ctx, '#8a7060', x + 2, y + 9, 1, 3); rect(ctx, '#8a5a34', x - 2, y + 12, 5, 3);
}

// ── foreground silhouettes: tall grass, wheat, poppies ────
const DARK = '#1c4030', DARK2 = '#28563a';
const fore = [
  { w: 44, h: 22, paint(g) {
    for (let i = 0; i < 26; i++) {
      const x = 5 + Math.floor(hash(i + 700) * 34), h = 8 + Math.floor(hash(i + 730) * 13), lean = hash(i + 760) - 0.5;
      for (let y = 0; y < h; y++) rect(g, i % 3 ? DARK : DARK2, Math.round(x + lean * y * y * 0.03), 21 - y);
    }
  } },
  { w: 38, h: 24, paint(g) {
    for (let i = 0; i < 9; i++) {
      const x = 4 + i * 4, h = 13 + Math.floor(hash(i + 800) * 8);
      rect(g, DARK, x, 24 - h, 1, h);
      if (i % 3 === 1) { rect(g, '#8c2c34', x - 2, 23 - h, 5, 3); rect(g, '#b04040', x - 1, 22 - h, 3, 2); } else for (let y = 0; y < 5; y++) rect(g, DARK2, x - 1 + (y % 2), 24 - h + y, 2, 1);
    }
  } },
  { w: 52, h: 18, paint(g) { blob(g, [[12, 16, 9], [38, 16, 10], [25, 11, 10]], ['#143428', DARK, DARK2], 1); } },
];

// ── things buried in the earth ────────────────────────────
const buried = { grass: [
  { w: 16, h: 9, paint(g, c) { blob(g, [[4, 5, 3.4], [11, 5, 4]], [c.dark, c.stone, mixHex(c.stone, c.light, 0.5)], -1); } },
  { w: 9, h: 7, paint(g, c) { blob(g, [[4, 3, 3.3]], [c.dark, c.stone, mixHex(c.stone, '#ffffff', 0.15)], -1); } },
  { w: 22, h: 14, paint(g, c) {                                     // amphora lying on its side
    const a = mixHex(c.light, '#c86a3c', 0.55), b = mixHex(c.dark, '#8a4428', 0.5);
    blob(g, [[7, 7, 5], [11, 7, 5]], [b, a, mixHex(c.light, '#e8a070', 0.4)], -1);
    rect(g, a, 16, 5, 4, 4); rect(g, b, 16, 8, 4, 1); rect(g, a, 20, 4, 1, 6); rect(g, b, 15, 2, 4, 1); rect(g, b, 18, 3, 1, 2); rect(g, b, 8, 3, 1, 9); rect(g, b, 10, 2, 1, 10);
  } },
  { w: 18, h: 13, paint(g, c) {                                     // ammonite
    const a = mixHex(c.stone, c.light, 0.2);
    for (let i = 0; i < 60; i++) { const an = i * 0.24, r = 1 + i * 0.085; rect(g, i % 4 ? a : c.dark, Math.round(8 + Math.cos(an) * r * 1.2), Math.round(6 + Math.sin(an) * r)); }
  } },
  { w: 20, h: 7, paint(g, c) {                                      // bone, faint
    const a = mixHex(c.stone, c.fill, 0.35);
    rect(g, a, 3, 3, 14, 2); for (const x of [1, 16]) { rect(g, a, x, 1, 3, 3); rect(g, a, x, 4, 3, 3); } rect(g, c.dark, 4, 5, 12, 1);
  } },
  { w: 30, h: 22, near: true, paint(g, c) {                         // roots
    const b = mixHex(c.dark, '#3c2010', 0.4);
    for (let r = 0; r < 4; r++) { let x = 12 + r * 2; for (let y = 0; y < 12 + r * 3; y++) { x += (r - 1.5) * 0.35 + Math.sin(y * 0.8 + r) * 0.5; rect(g, y < 6 ? b : c.dark, Math.round(x), y, y < 5 ? 2 : 1, 1); } }
  } },
] };

export const country = {
  layers: [
    { period: 640, top: 20, factor: 0.08, paint: paintFar },
    { period: 768, top: 66, factor: 0.22, head: 10, paint: paintMid, live: liveMid },
    { period: 640, top: 105, factor: 0.5, paint: paintNear },
  ],
  clouds: { kind: 'puffy', count: 7 },
  sky, fore, buried,
};
