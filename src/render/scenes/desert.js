// World 2, Έρημος: banded mesas and a rock arch, dunes with saguaros, ruins, an oasis and a camel
// caravan, a near sand ridge with bones and a broken cart. See parallax.js for what a scene is made of.

import { TAU, W, bayer, blob, clamp01, hexRgb, mixHex, mixRgb, mod, noise, rect } from '../pixels.js';
import { hash } from '../hash.js';

const wave = (x, P, k, ph) => Math.sin(TAU * k * x / P + ph);
const around = (d, P) => mod(d + P / 2, P) - P / 2;           // shortest signed distance on the tile

// ── far: a pale row of buttes behind darker mesas and an arch ──
const FAR_BASE = 90;
const BACK = [[40, 26, 40], [165, 8, 50], [255, 42, 46], [345, 5, 34], [455, 20, 54], [560, 34, 38]];   // [centre, half top, top y]
const FRONT = [[95, 34, 46], [215, 7, 57], [405, 24, 40], [520, 6, 62], [600, 14, 66]];
const ARCH = 302;

// Outline of a row: flat caps, a cliff, then a talus slope.
function mesaTop(x, P, list) {
  let top = FAR_BASE, side = 0;
  for (const [cx, half, y] of list) {
    const d = around(x - cx, P), out = Math.abs(d) - half - Math.floor(hash(x * 3 + cx) * 1.6);
    const cliff = (FAR_BASE - y) * 0.55;
    const v = out <= 0 ? y + (noise(x, cx, 9, 3) > 0.55 ? 2 : 0) : out <= 4 ? y + cliff * out / 4 : y + cliff + (out - 4) * 0.9;
    if (v < top) { top = v; side = Math.abs(d) < half - 5 ? 0 : Math.sign(d); }
  }
  return { top: Math.round(top), side };
}
// The arch: a humped slab on two legs with a hole through it.
function inArch(x, y) {
  const d = x - ARCH, a = Math.abs(d);
  if (a > 34 || y < 46 + (d / 34) ** 4 * 16 + Math.round(2 * noise(x, 0, 6, 8)) || y > FAR_BASE) return false;
  return ((d + 3) / (19 + 2 * noise(0, y, 5, 4))) ** 2 + ((y - 87) / 31) ** 2 > 1;
}

function paintFar(k) {
  const { P, pal, sunDir } = k, sky = hexRgb(pal.sky[1]), fill = hexRgb(pal.far.fill), ridge = hexRgb(pal.far.top);
  const tones = (t, haze) => mixRgb(t, sky, haze);
  const rows = [BACK, FRONT].map((list, r) => ({ cols: Array.from({ length: P }, (_, x) => mesaTop(x, P, list)), haze: r ? 0.12 : 0.5 }));
  const rock = (x, y, side, haze, edge) => {
    const band = mod(y + Math.round(1.5 * noise(x, 0, 23, 6)), 13);   // horizontal strata
    let c = band < 2 ? ridge : band < 4 ? mixRgb(fill, [120, 50, 60], 0.3) : band === 9 ? mixRgb(fill, ridge, 0.5) : fill;
    if (side * sunDir > 0) c = mixRgb(c, [255, 214, 150], 0.3);
    else if (side) c = mixRgb(c, [96, 44, 72], 0.34);
    if (noise(x, y * 0.12, 3, 12) > 0.7) c = mixRgb(c, [96, 44, 72], 0.2);        // erosion grooves
    if (edge) c = ridge;
    return tones(c, haze);
  };
  k.pixels((x, y) => {
    let c = null;
    for (const { cols, haze } of rows) {
      const { top, side } = cols[x];
      if (y >= top) c = rock(x, y, side, haze, y === top);
    }
    if (inArch(x, y)) c = rock(x, y, x - ARCH < -20 || (x - ARCH > 4 && x - ARCH < 20) ? -1 : x - ARCH > 22 || x - ARCH < -8 ? 1 : 0, 0.14, !inArch(x, y - 1));
    if (y >= FAR_BASE) c = tones(fill, 0.3);
    if (c && bayer(x, y) < clamp01((y - 62) / 36) * 0.85) c = mixRgb(c, sky, 0.38);   // haze, thicker downwards
    return c;
  });
}

// A dust devil now and then, wandering over the plain in front of the mesas.
function liveFar(ctx, k, x0, y0, t) {
  const lap = Math.floor(t / 17), p = t / 17 - lap, x = x0 + 150 + Math.floor(hash(lap + 31) * 3) * 190 + Math.round(p * 36);
  if (x < -16 || x > W + 16) return;
  ctx.globalAlpha = 0.85 * clamp01(Math.sin(Math.PI * p) * 2.5);
  for (let i = 0; i < 70; i++) {
    const f = (hash(i + 60) + t * 0.5) % 1, a = t * 9 + i * 2.4, r = 1 + f * f * 9;
    rect(ctx, i % 3 ? '#fcdca8' : '#b8745c', Math.round(x + Math.cos(a) * r + Math.sin(t * 2 + f * 5) * 2), Math.round(y0 + FAR_BASE - 2 - f * 44), i % 4 ? 1 : 2, 1);
  }
  ctx.globalAlpha = 1;
}

// ── middle: dunes, saguaros, ruins, oasis, caravan ────────
const BASE = 68, OASIS = 556, RUINS = 232;
// [crest x, height, length of the sunny slope, length of the shaded one]
const DUNES = [[92, 34, 150, 62], [330, 24, 128, 54], [452, 30, 112, 66], [700, 27, 100, 50]];
const HIND = [[28, 40, 110, 80], [210, 32, 100, 70], [392, 44, 120, 90], [630, 38, 110, 80]];

// The highest dune in every column: { y, cx, cy, s } with s > 0 on the side turned from the sun.
function duneLine(P, list, base, sunDir) {
  return Array.from({ length: P }, (_, x) => {
    let best = { y: base + 1.5 * wave(x, P, 6, 1), cx: 0, cy: base, s: -99 };
    for (const [cx, h, sunny, shady] of list) {
      const s = -around(x - cx, P) * sunDir, len = s > 0 ? shady : sunny, u = 1 - Math.abs(s) / len;
      const y = base - h * Math.pow(Math.max(0, u), 1.5);
      if (y < best.y - 0.2) best = { y, cx, cy: base - h, s };
    }
    best.y = Math.round(best.y);
    return best;
  });
}

function paintMid(k) {
  const { g, P, pal, sunDir } = k, sky = hexRgb(pal.sky[1]);
  const fill = hexRgb(pal.mid.fill), top = hexRgb(pal.mid.top), lit = mixRgb(fill, top, 0.7), dark = mixRgb(fill, [104, 48, 68], 0.36);
  const front = duneLine(P, DUNES, BASE, sunDir), hind = duneLine(P, HIND, BASE - 4, sunDir);
  const face = (d, x, y) => {
    const s = d.s - 3.5 * Math.sin((y - d.cy) / 6);                   // the shadow's edge winds down from the crest
    return d.s > -90 && s > 0 && y - d.cy < 26 + 4 * wave(x, P, 31, 0) - bayer(x, y) * 4 ? dark : null;
  };
  k.pixels((x, y) => {
    const d = front[x];
    if (y >= d.y) {
      let c = face(d, x, y) ?? (d.s > -90 && d.s <= 0 ? mixRgb(lit, fill, clamp01((y - d.y) / 18 + bayer(x, y) * 0.4 - 0.2)) : fill);
      if (y === d.y) c = d.s > 0 ? fill : top;
      if (y > BASE - 8 && mod(y + Math.round(2 * wave(x, P, 9, y)), 6) === 0 && noise(x, y, 17, 4) > 0.5) c = mixRgb(c, top, 0.35);
      return mixRgb(c, sky, 0.1);
    }
    const b = hind[x];
    if (y < b.y) return null;
    return mixRgb(face(b, x, y) ?? (y === b.y ? top : fill), sky, 0.42);
  });
  const ys = front.map(d => d.y);
  const put = (x, draw) => k.wrap(() => draw(x, ys[mod(x, P)]));
  // Saguaros: four kinds, spread well apart.
  [[24, 1, 0], [128, 0, 1], [176, 3, 0], [300, 2, 1], [384, 0, 0], [482, 1, 1], [662, 2, 0], [742, 3, 1]]
    .forEach(([x, kind, far]) => put(x, (px, y) => saguaro(g, px, y + (far ? 3 : 7), kind, sunDir)));
  put(RUINS, (x, y) => ruins(g, x, y + 7, sunDir));
  put(OASIS, x => oasis(g, x, BASE - 5, sunDir));
  k.ys = ys;
}

const CACTUS = ['#4c5c40', '#66764a', '#8a9058'];
// [height, arms as [side, height of the elbow, reach, rise]]
const SAGUARO = [[30, [[-1, 12, 5, 10], [1, 17, 5, 8]]], [22, [[1, 9, 5, 7]]], [17, []], [27, [[-1, 16, 4, 6], [1, 10, 6, 12]]]];
function saguaro(g, x, y, kind, sunDir) {
  const [h, arms] = SAGUARO[kind], l = sunDir < 0 ? 2 : 0, d = 2 - l;
  const post = (px, py, ph) => { rect(g, CACTUS[1], px, py + 1, 3, ph - 1); rect(g, CACTUS[1], px + 1, py); rect(g, CACTUS[2], px + d, py + 1, 1, ph - 1); rect(g, CACTUS[0], px + l, py + 1, 1, ph - 1); };
  for (const [side, at, reach, rise] of arms) {
    const ex = side < 0 ? x - reach - 1 : x + reach - 1;
    rect(g, CACTUS[1], Math.min(x, ex), y - at, reach + 2, 3); rect(g, CACTUS[0], Math.min(x, ex) + 1, y - at + 2, reach, 1);
    post(ex, y - at - rise, rise + 2);
  }
  post(x - 1, y - h, h);
  rect(g, '#8c5438', x - 3, y, 7, 1);
}

const STONE = ['#80504c', '#b88068', '#e8c098'];
function ruins(g, x, y, sunDir) {
  const column = (cx, h, cap) => {
    rect(g, STONE[1], cx, y - h, 5, h); rect(g, STONE[0], sunDir > 0 ? cx : cx + 3, y - h, 2, h); rect(g, STONE[2], sunDir > 0 ? cx + 4 : cx, y - h, 1, h);
    for (let r = 6; r < h; r += 6) rect(g, STONE[0], cx, y - r, 5, 1);
    if (cap) { rect(g, STONE[1], cx - 2, y - h - 2, 9, 2); rect(g, STONE[2], cx - 2, y - h - 3, 9, 1); }
    else { rect(g, STONE[1], cx, y - h - 2, 2, 2); rect(g, STONE[1], cx + 3, y - h - 1, 1, 1); }     // broken off
  };
  column(x - 30, 24, true); column(x - 18, 24, true); rect(g, STONE[1], x - 32, y - 31, 21, 4); rect(g, STONE[2], x - 32, y - 31, 21, 1);
  column(x - 4, 14, false); column(x + 8, 7, false);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6 - r; i++) {       // wall, stepped where it fell
    const bx = x + 18 + i * 7 + (r % 2) * 3, by = y - 4 - r * 4;
    rect(g, STONE[1], bx, by, 6, 3); rect(g, STONE[2], bx, by, 6, 1); rect(g, STONE[0], bx, by + 3, 7, 1);
  }
  rect(g, STONE[1], x - 46, y - 3, 9, 4); rect(g, STONE[2], x - 46, y - 3, 9, 1); rect(g, STONE[0], x - 43, y - 3, 1, 4);   // fallen drum
  for (let i = 0; i < 90; i += 2) rect(g, '#d08850', x - 46 + i, y + 1 - (hash(i + 8) > 0.6 ? 1 : 0), 3, 3);   // sand over the feet
}

function oasis(g, x, y, sunDir) {
  for (let r = -5; r <= 5; r++) {                                   // pond with a green rim
    const hw = Math.round(36 * Math.sqrt(1 - (r / 6) ** 2));
    rect(g, '#788048', x - hw - 4, y + r, 2 * hw + 9, 1);
    if (Math.abs(r) < 5) rect(g, r < -2 ? '#4c747c' : '#6c9ca0', x - hw, y + r, 2 * hw + 1, 1);
  }
  for (let i = 0; i < 9; i++) rect(g, '#c4d8c8', x - 24 + Math.floor(hash(i + 20) * 46), y - 2 + i % 5, 3 + i % 3, 1);
  for (const [dx, h, lean] of [[-30, 30, -8], [-20, 40, 3], [30, 34, 9]]) palm(g, x + dx, y - 3, h, lean, sunDir);
  for (let i = 0; i < 40; i++) {                                    // reeds and shrubs
    const px = x - 46 + Math.floor(hash(i + 90) * 30) + (i % 2 ? 60 : 0), h = 3 + Math.floor(hash(i + 91) * 6);
    rect(g, i % 3 ? '#667440' : '#889050', px, y + 1 - h + (i % 4), 1, h);
  }
}
function palm(g, x, y, h, lean, sunDir) {
  let tx = x;
  for (let i = 0; i < h; i++) {
    tx = x + Math.round(lean * (i / h) ** 2);
    rect(g, i % 4 ? '#8c5c40' : '#6c4434', tx - 1, y - i, 3, 1); rect(g, '#b07c50', tx + sunDir, y - i);
  }
  const ty = y - h;
  for (const [dx, up, drop] of [[-15, 3, 9], [15, 3, 9], [-11, 8, 4], [11, 8, 4], [-3, 10, 2], [-9, -1, 10], [10, -1, 10]]) {
    for (let i = 0; i <= 14; i++) {                                 // fronds: arcs with hanging leaflets
      const u = i / 14, px = Math.round(tx + dx * u), py = Math.round(ty - up * 4 * u * (1 - u) + drop * u * u);
      rect(g, dx * sunDir > 0 ? '#809050' : '#526c40', px, py, 2, 1);
      if (i > 2) rect(g, '#526c40', px, py + 1, 1, i < 12 ? 2 : 1);
    }
  }
  rect(g, '#6c4434', tx - 2, ty, 5, 3);
}

// Four camels and their driver, ambling along the dune line.
function camel(ctx, x, y, step, rider) {
  const c = '#74443c';
  rect(ctx, c, x, y - 9, 10, 4); rect(ctx, c, x + 2, y - 11, 5, 2); rect(ctx, c, x + 3, y - 12, 3, 1);
  rect(ctx, c, x + 9, y - 10, 3, 3); rect(ctx, c, x + 11, y - 13, 2, 4); rect(ctx, c, x + 12, y - 14, 4, 2); rect(ctx, c, x - 1, y - 8, 1, 4);
  for (const [dx, a] of [[0, 1], [2, -1], [7, -1], [9, 1]]) { rect(ctx, c, x + dx, y - 5, 1, 3); rect(ctx, c, x + dx + (step ? a : 0), y - 2, 1, 2); }
  if (rider) { rect(ctx, '#e8d0c0', x + 3, y - 17, 3, 5); rect(ctx, '#8c4450', x + 3, y - 19, 3, 2); }
  else { rect(ctx, '#9c5444', x + 1, y - 11, 7, 3); rect(ctx, '#c89878', x + 1, y - 9, 7, 1); }
}
function liveMid(ctx, k, x0, y0, t) {
  const head = mod(330 + t * 4, k.P);
  for (let i = 0; i < 4; i++) {
    const at = Math.round(head - i * 25), x = x0 + at;
    if (x < -26 || x > W + 4) continue;
    const y = y0 + k.ys[mod(at + 5, k.P)] + 2;
    camel(ctx, x, y, Math.floor(t * 2.5 + i) % 2, i === 0);
    if (i) rect(ctx, '#9c6c58', x + 16, y - 11, 9, 1);              // lead rope
  }
}

// ── near: a low sand ridge with bushes, bones and a broken cart ──
const ridge = (x, P) => 27 + 3 * wave(x, P, 2, 0.8) + 2 * wave(x, P, 5, 2.6) + wave(x, P, 11, 1);

function paintNear(k) {
  const { g, P, pal, sunDir } = k, fill = hexRgb(pal.near.fill), top = hexRgb(pal.near.top), deep = [62, 24, 32];
  const ys = Array.from({ length: P }, (_, x) => Math.round(ridge(x, P)));
  k.pixels((x, y) => {
    const dy = y - ys[x];
    if (dy < 0) return null;
    let c = dy < 1 || (dy < 6 && bayer(x, y) < 0.6 - dy * 0.1) ? top : fill;
    const line = mod(y - Math.round(2.5 * wave(x, P, 14, y * 0.09) + 3 * wave(x, P, 3, 1)), 7);   // wind ripples
    if (dy > 5 && line < 2 && noise(x, y, 19, 9) > 0.45) c = line ? mixRgb(fill, deep, 0.2) : mixRgb(fill, top, 0.45);
    const depth = clamp01((dy - 22) / 80) * 3, step = Math.floor(depth) + (depth % 1 > bayer(x, y) ? 1 : 0);   // pits get darker downwards
    return step ? mixRgb(c, deep, step * 0.23) : c;
  });
  const put = (x, draw) => k.wrap(() => draw(x, ys[mod(x, P)] + 2));
  for (const [x, s] of [[30, 1], [118, 2], [206, 3], [338, 4], [452, 5], [548, 6]]) put(x, (px, y) => bush(g, px, y, s));
  for (const [x, n] of [[74, 0], [272, 1], [586, 0]]) put(x, (px, y) => (n ? pear : barrel)(g, px, y, sunDir));
  for (const [x, r] of [[14, 4], [150, 3], [161, 2], [300, 5], [420, 3], [516, 4], [524, 2]]) {
    put(x, (px, y) => blob(g, [[px - r, y, r * 0.6], [px, y - r * 0.4, r]], ['#6c3430', '#8c4c34', '#b87048'], sunDir));
  }
  put(160, (x, y) => bones(g, x + 16, y));
  put(384, (x, y) => cart(g, x, y));
}

function bush(g, x, y, seed) {                                      // dry twigs
  for (let i = 0; i < 11; i++) {
    const lean = (i - 5) / 5 + (hash(seed * 17 + i) - 0.5) * 0.6, h = 5 + Math.floor(hash(seed * 31 + i) * 7);
    for (let j = 0; j < h; j++) {
      const px = Math.round(x + lean * j), py = y - j;
      rect(g, i % 3 ? '#643428' : '#b07848', px, py);
      if (j === h - 3) rect(g, '#784030', px + (lean < 0 ? -1 : 1), py - 1);
    }
  }
}
function barrel(g, x, y, sunDir) {
  for (const [dx, w, h] of [[0, 7, 9], [8, 5, 6]]) {
    rect(g, '#566038', x + dx, y - h + 2, w, h - 2); rect(g, '#566038', x + dx + 1, y - h, w - 2, 2);
    for (let i = 1; i < w; i += 2) rect(g, '#40482c', x + dx + i, y - h + 1, 1, h - 1);
    rect(g, '#7c8048', sunDir < 0 ? x + dx : x + dx + w - 1, y - h + 2, 1, h - 3);
  }
}
function pear(g, x, y, sunDir) {
  for (const [dx, dy, r] of [[0, -4, 4], [-5, -9, 3], [4, -10, 3.5], [6, -16, 2.5]]) blob(g, [[x + dx, y + dy, r]], ['#40482c', '#566038', '#7c8048'], sunDir);
  rect(g, '#a04c48', x - 6, y - 13, 2, 2); rect(g, '#a04c48', x + 7, y - 19, 2, 2);
}
function bones(g, x, y) {
  const a = '#dcc4a8', b = '#a88470';
  for (let i = 0; i < 4; i++) {                                     // ribs sticking out of the sand
    const rx = x + i * 6, h = 11 - i * 2;
    rect(g, a, rx, y - h, 1, h); rect(g, a, rx - 1, y - h - 1, 1, 2); rect(g, a, rx - 3, y - h - 2, 2, 1); rect(g, b, rx + 1, y - h + 1, 1, h - 1);
  }
  rect(g, b, x - 2, y - 1, 24, 1);
  const s = x - 20;                                                 // horned skull
  rect(g, a, s, y - 7, 9, 4); rect(g, a, s + 2, y - 3, 5, 3); rect(g, b, s + 3, y, 3, 1);
  rect(g, '#643428', s + 1, y - 6, 2, 2); rect(g, '#643428', s + 6, y - 6, 2, 2); rect(g, '#643428', s + 4, y - 2, 1, 2);
  for (const [o, d] of [[-1, -1], [9, 1]]) { rect(g, b, s + o, y - 7, 1, 1); rect(g, a, s + o + d, y - 8, 1, 1); rect(g, a, s + o + 2 * d, y - 10, 1, 2); rect(g, a, s + o + d, y - 11, 1, 1); }
}
function cart(g, x, y) {
  const a = '#8c4c30', b = '#643428', c = '#b07048';
  for (let i = 0; i < 34; i++) {                                    // tipped bed with side planks
    const py = y - 4 - Math.round(i * 0.24);
    rect(g, a, x + i, py - 5, 1, 5); rect(g, c, x + i, py - 6); rect(g, b, x + i, py);
    if (i % 8 === 2) rect(g, b, x + i, py - 10, 2, 10);
    if (i < 25) rect(g, a, x + i, py - 9, 1, 2);
  }
  for (let i = 0; i < 14; i++) rect(g, b, x - i, y - 4 + (i >> 2), 1, 2);   // shaft in the sand
  const wheel = (cx, cy, r, from) => {
    for (let i = from; i < 64; i++) {
      const an = i * TAU / 64;
      rect(g, b, Math.round(cx + Math.cos(an) * r), Math.round(cy + Math.sin(an) * r), 2, 2);
    }
    for (let s = 0; s < 6; s++) for (let q = 2; q < r; q++) if (from === 0 || s < 5) rect(g, c, Math.round(cx + Math.cos(s * TAU / 6 + 0.3) * q), Math.round(cy + Math.sin(s * TAU / 6 + 0.3) * q));
    rect(g, a, cx - 1, cy - 1, 3, 3);
  };
  wheel(x + 24, y - 6, 8, 0);
  wheel(x + 52, y - 2, 7, 24);                                      // the other one, broken off and half buried
  rect(g, '#a85a2c', x + 42, y + 2, 22, 5);
}

// A tumbleweed bouncing by now and then.
function liveNear(ctx, k, x0, y0, t) {
  const lap = Math.floor(t / 13), p = t - lap * 13, at = Math.round(mod(hash(lap + 40) * k.P + 200 - p * 34, k.P)), x = x0 + at;
  if (x < -8 || x > W + 8) return;
  const y = Math.round(y0 + ridge(at, k.P) - 3 - Math.abs(Math.sin(p * 4)) * 7);
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4 - p * 6, r = 2 + hash(i + 70) * 3.5;
    rect(ctx, i % 3 ? '#683824' : '#a87444', Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1);
  }
}

// ── sky life: two vultures circling ───────────────────────
function sky(ctx, t, camPx) {
  const cx = mod(250 - camPx * 0.02, 620) - 60;
  if (cx < -60 || cx > W + 60) return;
  for (let i = 0; i < 2; i++) {
    const a = t * (0.35 - i * 0.07) + i * 2.6, x = Math.round(cx + i * 34 + Math.cos(a) * (30 - i * 9)), y = Math.round(36 + i * 17 + Math.sin(a) * 9);
    const flap = Math.sin(t * 1.7 + i * 2) > 0.85 ? 1 : 0, c = '#5c2c30', head = Math.sin(a) < 0 ? 1 : -1;
    rect(ctx, c, x - 2, y, 5, 2); rect(ctx, c, x - 1, y + 2, 3, 1); rect(ctx, c, x + head * 3, y, 1, 1); rect(ctx, '#c87860', x + head * 4, y); rect(ctx, c, x - head * 3, y + 1);
    for (const d of [-1, 1]) {                                      // long flat wings with fingered tips
      const wing = (from, w, dy, h = 1) => rect(ctx, c, d < 0 ? x - from - w + 1 : x + from, y - dy, w, h);
      wing(3, 4, flap, 2); wing(7, 4, flap * 2); wing(11, 2, 1 + flap * 3); wing(10, 2, flap * 2 - 1);
    }
  }
}

// ── foreground silhouettes: dry grass, a cactus, rocks ────
const DARK = '#4a1e18', DARK2 = '#6a3020';
const fore = [
  { w: 44, h: 22, paint(g) {
    for (let i = 0; i < 24; i++) {
      const x = 14 + Math.floor(hash(i + 710) * 16), h = 8 + Math.floor(hash(i + 740) * 13), lean = (x - 21) / 9 + hash(i + 770) - 0.5;
      for (let y = 0; y < h; y++) rect(g, i % 3 ? DARK : DARK2, Math.round(x + lean * y * y * 0.045), 21 - y);
    }
  } },
  { w: 22, h: 24, paint(g) {
    rect(g, DARK, 9, 2, 5, 22); rect(g, DARK, 10, 1, 3, 1); rect(g, DARK2, 10, 3, 1, 21);
    rect(g, DARK, 2, 12, 7, 4); rect(g, DARK, 2, 6, 4, 6); rect(g, DARK, 3, 5, 2, 1); rect(g, DARK, 14, 15, 6, 4); rect(g, DARK, 16, 10, 4, 5); rect(g, DARK, 17, 9, 2, 1);
    rect(g, DARK2, 3, 7, 1, 8); rect(g, DARK2, 17, 11, 1, 6);
  } },
  { w: 52, h: 18, paint(g) { blob(g, [[11, 17, 9], [39, 18, 9], [25, 14, 11]], ['#3a1614', DARK, DARK2], -1); } },
];

// ── things buried in the earth ────────────────────────────
// `tone(c)` gives the two colours [shape, shadow] that sit quietly in that surface.
const fish = tone => ({ w: 24, h: 11, paint(g, c) {                 // fossil fish
  const [a, b] = tone(c);
  rect(g, a, 4, 5, 15, 1);
  for (let x = 6; x < 17; x += 2) { const h = x < 11 ? 4 : x < 15 ? 3 : 2; rect(g, a, x, 5 - h, 1, 2 * h + 1); rect(g, b, x + 1, 5 - h + 1, 1, 2 * h - 1); }
  rect(g, a, 18, 3, 4, 5); rect(g, b, 19, 4, 1, 1); for (let i = 0; i < 4; i++) { rect(g, a, 3 - i, 4 - i); rect(g, a, 3 - i, 6 + i); }
} });
const strata = tone => ({ w: 28, h: 10, paint(g, c) {               // layered stone
  const [a, b] = tone(c);
  for (const [x, y, w] of [[5, 0, 16], [1, 3, 24], [3, 6, 25]]) { rect(g, a, x, y, w, 3); rect(g, b, x + 1, y + 2, w - 1, 1); }
} });
const soft = () => ['#d0a060', '#c08c50'], grey = () => ['#90909a', '#606068'], tar = () => ['#60646e', '#383b43'];
const buried = {
  sand: [
    fish(soft), strata(soft),
    { w: 14, h: 11, paint(g) {                                      // pottery shard with a painted band
      for (let y = 0; y < 10; y++) rect(g, '#cc8c54', 1 + (y >> 2), y, 12 - (y >> 1) - (y >> 2), 1);
      rect(g, '#a86840', 2, 3, 9, 1); for (let x = 3; x < 10; x += 2) rect(g, '#a86840', x, 5 + (x % 4 === 1 ? 1 : 0));
      rect(g, '#b87c48', 4, 10, 5, 1);
    } },
    { w: 15, h: 14, paint(g) {                                      // skeleton hand
      const a = '#f4dcac', b = '#c89c60';
      rect(g, a, 5, 9, 6, 2); rect(g, b, 6, 11, 4, 3); rect(g, a, 7, 11, 1, 3);
      for (const [x, y, lean] of [[3, 3, 1], [6, 0, 0], [9, 1, 0], [12, 3, -1]]) for (let i = y; i < 9; i++) if (i % 3 !== 2) rect(g, a, x + Math.round(lean * (i - y) / 4), i);
      for (const [x, y] of [[1, 8], [2, 9], [3, 10]]) rect(g, a, x, y, 2, 1);
    } },
    { w: 30, h: 18, near: true, paint(g) {                          // snake burrow
      for (let i = 0; i < 40; i++) { const y = Math.round(i * 0.3), x = Math.round(4 + i * 0.35 + 5 * Math.sin(i * 0.2)); rect(g, '#c4945a', x, y, 3, 2); }
      rect(g, '#c4945a', 18, 11, 10, 6); rect(g, '#c4945a', 20, 10, 6, 8); rect(g, '#d8ac68', 21, 13, 5, 2); rect(g, '#a87844', 26, 13);
    } },
    { w: 20, h: 8, paint(g) { blob(g, [[4, 4, 3.3], [13, 4, 3.6]], ['#c4945a', '#d4a866', '#e0b870'], -1); } },
  ],
  rock: [fish(grey), strata(grey)],
  asphalt: [strata(tar), fish(tar)],
};

export const desert = {
  layers: [
    { period: 640, top: 20, factor: 0.08, paint: paintFar, live: liveFar },
    { period: 768, top: 62, factor: 0.22, head: 12, paint: paintMid, live: liveMid },
    { period: 640, top: 105, factor: 0.5, head: 8, paint: paintNear, live: liveNear },
  ],
  clouds: { kind: 'puffy', count: 4 },
  sky, fore, buried,
};
