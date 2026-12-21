// World 6, Ηφαίστειο: a smoking volcano over dark ridges, basalt cliffs with lava falls and a
// swallowed temple, a crust of cooled lava. Whatever glows here stays duller than the real lava.
// See parallax.js for what a scene is made of.

import { TAU, W, bayer, blob, clamp01, hexRgb, mixRgb, mod, noise, rect } from '../pixels.js';
import { hash } from '../hash.js';

const wave = (x, P, k, ph) => Math.sin(TAU * k * x / P + ph);
const jag = (x, P, k, ph) => Math.abs(wave(x, P, k, ph));

// ── far: the volcano, two smaller cones and dark ridges ───
// x, summit y, half width of the crater, half width of the foot
const CONES = [[230, 30, 13, 190], [452, 62, 6, 92], [566, 72, 4, 74]];
const FAR_FOOT = 118;
function coneTop(x, P, [cx, peak, cr, foot]) {
  const d = Math.abs(mod(x - cx + P / 2, P) - P / 2);
  if (d < cr) return peak + 3 - Math.round(3 * (d / cr) ** 2);          // the notch of the crater
  const u = clamp01((d - cr) / (foot - cr));
  return peak + (FAR_FOOT - peak) * (1 - (1 - u) ** 1.7) + (jag(x, P, 37, cx) * 4 + jag(x, P, 71, 1) * 2) * Math.min(1, u * 5);
}
const ridge = (x, P) => 84 + 14 * jag(x, P, 3, 0.8) + 8 * jag(x, P, 8, 2) + 3 * jag(x, P, 23, 0.3);

function paintFar(k) {
  const { g, P, pal, sunDir } = k, sky = hexRgb(pal.sky[1]);
  const rock = hexRgb(pal.far.fill), lit = hexRgb(pal.far.top), dark = mixRgb(rock, [20, 4, 10], 0.3), back = mixRgb(dark, rock, 0.3);
  const cone = x => Math.round(Math.min(...CONES.map(c => coneTop(mod(x, P), P, c))));
  k.pixels((x, y) => {
    const t = cone(x), r = Math.round(ridge(x, P)), haze = clamp01((y - 70) / 44) * 0.7;
    let c;
    if (y >= r) c = y === r ? rock : back;
    else if (y >= t) {
      const dy = y - t, at = x - Math.round(dy * 0.5), slope = cone(at + 3) - cone(at - 3);   // gullies lean down the flank
      c = slope * sunDir > 2 ? lit : slope * sunDir < -2 ? dark : rock;
      if (dy > 3 && noise(x + (x < 230 ? y : -y) * 0.6, y * 0.12, 5, 3) > 0.66) c = mixRgb(c, dark, 0.6);
      if (Math.abs(x - 230) < 34 && dy < 16 && bayer(x, y) < 0.6 - dy * 0.04) c = mixRgb(c, [190, 80, 40], 0.45);   // glow on the rim
    } else return null;
    return bayer(x, y) < haze ? mixRgb(c, sky, 0.45) : c;
  });
  // Lava streams run down the flanks, fork, and cool towards the foot.
  k.streams = [];
  const run = (x, y, lean, len, seed, width) => {
    for (let i = 0; i < len; i++, y++) {
      x += lean + (hash(seed + Math.floor(i / 4)) - 0.5) * 1.8;
      const px = Math.round(x), py = Math.max(y, cone(px) + 1), f = i / len;
      if (py > ridge(px, P) - 1) return;
      y = py;
      rect(g, f < 0.4 ? '#b84424' : f < 0.75 ? '#983220' : '#782820', px, py, f < 0.45 ? width : 1, 1);
      if (f < 0.45 && width > 1) rect(g, '#d06a34', px + (lean < 0 ? 1 : 0), py);
      if (f < 0.8) k.streams.push({ x: px, y: py, s: i + seed });
      if (i === Math.floor(len * 0.35) && width > 1) run(x, py + 1, -lean * 0.6 + (lean < 0 ? 0.4 : -0.4), len * 0.5, seed + 40, 1);
    }
  };
  run(222, 34, -0.75, 56, 11, 2); run(233, 33, 0.1, 46, 23, 2); run(240, 34, 0.9, 62, 57, 2); run(451, 65, 0.6, 22, 81, 1);
  for (const [cx, peak, cr] of CONES.slice(0, 2)) {                   // the glowing crater
    rect(g, '#8c2c1c', cx - cr, peak, 2 * cr + 1, 3); rect(g, '#c04c28', cx - cr + 2, peak + 1, 2 * cr - 3, 2); rect(g, '#e07c3c', cx - cr + 4, peak + 2, 2 * cr - 7, 1);
  }
}

// A stepped puff of smoke.
function puff(ctx, color, x, y, r) {
  ctx.fillStyle = color;
  ctx.fillRect(x - r, y - (r >> 1), 2 * r, r); ctx.fillRect(x - (r >> 1), y - r, r, 2 * r);
  ctx.fillRect(x - r + 2, y - r + 2, 2 * r - 4, 2 * r - 4);
}

function liveFar(ctx, k, x0, y0, t) {
  const cx = x0 + 230, cy = y0 + 30;
  if (cx > -140 && cx < W + 60) {
    for (let i = 8; i >= 0; i--) {                                   // the plume, leaning with the wind
      const f = (t * 0.045 + i / 9) % 1, r = 4 + Math.round(f * 11);
      const x = Math.round(cx + f * 30 + f * f * 70 + 3 * Math.sin(i * 2.4 + t * 0.6)), y = Math.round(cy - 2 - f * 34);
      ctx.globalAlpha = 0.9 * Math.min(1, (1 - f) * 1.8, 0.3 + f * 6);
      puff(ctx, f < 0.18 ? '#7a2c24' : '#2e1218', x, y, r);
      puff(ctx, f < 0.18 ? '#a84428' : '#4c2024', x - 2, y + 2, r - 3);
    }
    ctx.globalAlpha = 1;
    const lap = Math.floor(t / 7), p = (t - lap * 7) / 1.4;          // a burst of sparks now and then
    if (p < 1) for (let i = 0; i < 12; i++) {
      const vx = (hash(lap * 13 + i) - 0.5) * 44, vy = 26 + hash(lap * 13 + i + 50) * 22;
      rect(ctx, p < 0.5 ? '#e89048' : '#b04824', Math.round(cx + vx * p), Math.round(cy - vy * p + 34 * p * p));
    }
  }
  for (const s of k.streams) {                                      // bright clots sliding down
    const x = x0 + s.x;
    if (x >= 0 && x < W && mod(s.s - Math.floor(t * 7), 13) < 2) rect(ctx, '#d87038', x, y0 + s.y);
  }
}

// ── middle: basalt, lava falls, dead trees, a temple ──────
const BASE = 66, POOL = BASE - 8;
const BLACK = '#1a0a10', ROCK = '#2a1218', FACE = '#3c1c22', RIM = '#743028';
const scree = (x, P) => 62 + 3 * wave(x, P, 5, 1) + 4 * jag(x, P, 19, 0.4) + 2 * jag(x, P, 43, 2);

// One hexagonal column: a lit top, two facets and a few cracks.
function column(g, x, top, w, sunDir, seed) {
  const half = w >> 1, h = BASE + 6 - top;
  rect(g, ROCK, x, top, w, h);
  rect(g, FACE, sunDir > 0 ? x + half : x, top, half, h);
  rect(g, BLACK, x + w - 1, top, 1, h);
  rect(g, FACE, x + 1, top - 2, w - 2, 1); rect(g, RIM, x, top - 1, w, 1); rect(g, RIM, x + 2, top - 2, w - 4, 1);
  for (let y = top + 6 + (seed * 5) % 9; y < BASE; y += 11 + (seed * 3) % 7) rect(g, BLACK, x, y, w - 1, 1);
}
const columns = (g, x, tops, w, sunDir) => tops.forEach((top, i) => column(g, x + i * (w - 1), top, w, sunDir, i + x));

// A broken cliff: jagged crown, ledges and vertical clefts.
function cliff(g, x, w, top, sunDir, seed) {
  for (let i = 0; i < w; i++) {
    const u = (i + 0.5) / w, edge = Math.min(1, Math.min(u, 1 - u) * 3.2), facet = Math.floor((i + seed) / 6);
    const y = Math.round(BASE - (BASE - top) * edge ** 0.6 + hash(facet + seed) * 9 + Math.abs(mod(i, 6) - 3));
    const lit = hash(facet * 3 + seed) > 0.5;
    rect(g, lit ? FACE : ROCK, x + i, y, 1, BASE + 8 - y);
    rect(g, RIM, x + i, y, 1, 1);
    if (mod(i + seed, 6) === 0) rect(g, BLACK, x + i, y + 2, 1, BASE - y);
    for (let ly = y + 7 + (facet % 4) * 3; ly < BASE; ly += 13) { rect(g, BLACK, x + i, ly); if (lit) rect(g, FACE, x + i, ly + 1); }
  }
}

// A lava fall from a notch into a small dull pool behind a lip of rock.
function fall(g, k, x, top, w) {
  rect(g, BLACK, x - 2, top - 1, w + 4, BASE - top);
  for (let y = top; y < POOL + 2; y++) {
    const wd = w + (y > POOL - 8 ? 1 : 0), dx = Math.round(Math.sin(y * 0.23 + x));
    rect(g, '#6c2018', x + dx - 1, y, wd + 2, 1); rect(g, '#9c3420', x + dx, y, wd, 1); rect(g, '#b84c28', x + dx + 1, y, Math.max(1, wd - 3), 1);
  }
  rect(g, '#6c2018', x - 9, POOL, w + 18, 4); rect(g, '#9c3420', x - 7, POOL, w + 14, 2); rect(g, '#c05c2c', x - 3, POOL, w + 6, 1);
  for (let i = -12; i < w + 12; i += 5) {                            // the lip
    const r = 2 + Math.floor(hash(i + x) * 3);
    for (let y = 0; y < r; y++) rect(g, y ? ROCK : RIM, x + i + (r - y > 2 ? 1 : 0), POOL + 3 - r + y, 7 - (r - y > 2 ? 2 : 0), 1);
    rect(g, ROCK, x + i, POOL + 3, 7, BASE - POOL + 2);
  }
  g.globalAlpha = 0.1;
  for (let r = 0; r < 4; r++) rect(g, '#e06030', x - 6 - r * 2, top + 8 + r * 5, w + 12 + r * 4, POOL - top - 6 - r * 5);
  g.globalAlpha = 1;
  k.falls.push({ x, top, w });
}

function deadTree(g, x, y, h, lean) {
  const limb = (px, py, dx, len, wd) => {
    for (let i = 0; i < len; i++) rect(g, '#10060a', Math.round(px + dx * i), py - Math.round(i * (1 - Math.abs(dx) * 0.4)), wd, 1);
  };
  for (let i = 0; i < h; i++) rect(g, '#10060a', x + Math.round(lean * Math.sin(i / h * 2)), y - i, i < h * 0.6 ? 2 : 1, 2);
  limb(x, y - (h >> 1), -0.8, h * 0.4, 1); limb(x + 1, y - Math.round(h * 0.68), 0.9, h * 0.35, 1); limb(x + lean, y - h + 2, -0.4, h * 0.2, 1);
  rect(g, RIM, x, y - (h >> 2), 1, h >> 2);
}

// The stone face, half swallowed by a flow of rock, and what is left of its temple.
function temple(g, x, sunDir) {
  const stone = '#4c2c30', hi = '#70443c', lo = '#2c161c';
  rect(g, lo, x - 4, BASE - 8, 96, 14); rect(g, stone, x - 4, BASE - 8, 96, 2);   // steps
  rect(g, hi, x - 4, BASE - 9, 96, 1);
  [[46, 34], [58, 34], [70, 22], [82, 11]].forEach(([dx, h], i) => {  // fluted columns, two broken
    const px = x + dx, y = BASE - 8 - h;
    rect(g, stone, px, y, 7, h); rect(g, hi, sunDir > 0 ? px + 5 : px, y, 2, h); rect(g, lo, px + 3, y + 2, 1, h - 2);
    if (i < 2) { rect(g, hi, px - 2, y - 2, 11, 2); rect(g, stone, px - 1, y, 9, 1); }
    else { rect(g, hi, px, y - 2, 3, 2); rect(g, stone, px + 4, y - 1, 2, 1); }
  });
  rect(g, stone, x + 43, BASE - 49, 24, 5); rect(g, hi, x + 43, BASE - 49, 24, 1);
  for (let r = 0; r < 7; r++) rect(g, r ? stone : hi, x + 43 + r * 2, BASE - 50 - r, 20 - r * 3, 1);
  for (let y = 0; y < 40; y++) {                                      // the head
    const hw = y < 6 ? 9 + y : y < 32 ? 15 : 15 - ((y - 32) >> 1), l = x + 18 - hw;
    rect(g, stone, l, BASE - 46 + y, 2 * hw, 1); rect(g, hi, sunDir > 0 ? l + 2 * hw - 5 : l, BASE - 46 + y, 5, 1);
  }
  const top = BASE - 46;
  rect(g, hi, x + 6, top, 24, 1); rect(g, lo, x + 3, top + 7, 30, 2);       // headband
  for (let i = 0; i < 5; i++) rect(g, lo, x + 7 + i * 5, top + 2, 2, 4);
  rect(g, hi, x + 6, top + 13, 10, 2); rect(g, hi, x + 20, top + 13, 10, 2);  // brows, eyes
  rect(g, lo, x + 7, top + 15, 9, 4); rect(g, lo, x + 20, top + 15, 9, 4); rect(g, stone, x + 10, top + 17, 3, 1); rect(g, stone, x + 23, top + 17, 3, 1);
  rect(g, hi, x + 16, top + 14, 4, 11); rect(g, lo, x + 14, top + 24, 8, 2);  // nose, mouth
  rect(g, lo, x + 11, top + 29, 14, 2); rect(g, hi, x + 12, top + 31, 12, 1);
  rect(g, lo, x + 24, top + 2, 1, 7); rect(g, lo, x + 25, top + 8, 1, 5); rect(g, lo, x + 26, top + 12, 1, 6);   // crack
  for (let i = -26; i < 40; i++) {                                    // the flow that swallows it
    const rise = i < 6 ? (i + 26) / 32 : 1 - (i - 6) / 34;
    const y = Math.round(BASE - 2 - 24 * rise ** 1.3 + hash((i >> 2) + 90) * 4 + Math.abs(mod(i, 5) - 2));
    rect(g, i < 6 === sunDir < 0 ? FACE : ROCK, x + i, y, 1, BASE + 6 - y); rect(g, RIM, x + i, y, 1, 1);
    if (mod(i, 9) === 0) rect(g, BLACK, x + i, y + 3, 1, BASE - y);
  }
}

function paintMid(k) {
  const { g, P, sunDir } = k;
  k.falls = [];
  k.wrap(() => {
    cliff(g, 22, 112, 12, sunDir, 3);
    fall(g, k, 72, 24, 7);
    columns(g, 118, [44, 36, 40, 50, 56], 9, sunDir);
    columns(g, 236, [52, 46, 30, 22, 34, 28, 42, 54], 10, sunDir);
    temple(g, 390, sunDir);
    cliff(g, 526, 130, 6, sunDir, 8);
    fall(g, k, 576, 20, 8); fall(g, k, 618, 36, 4);
    columns(g, 638, [46, 38, 48, 58], 9, sunDir);
  });
  const fill = hexRgb(k.pal.mid.fill), top = hexRgb(k.pal.mid.top), low = hexRgb(ROCK);
  k.pixels((x, y) => {                                                // rubble in front of everything
    const dy = y - Math.round(scree(x, P));
    if (dy < 0) return null;
    if (dy === 0) return top;
    return dy > 2 && (noise(x, dy, 4, 17) > 0.68 || bayer(x, y) < (dy - 20) / 30) ? low : fill;
  });
  for (const [x, th, lean] of [[186, 28, 3], [200, 19, -2], [214, 13, 2], [356, 22, -3], [704, 30, -3], [722, 17, 2], [12, 15, 2]]) {
    deadTree(g, x, Math.round(scree(x, P)) + 2, th, lean);
  }
}

function liveMid(ctx, k, x0, y0, t) {
  for (const { x, top, w } of k.falls) {
    const fx = x0 + x;
    if (fx < -24 || fx > W + 16) continue;
    for (let i = 0; i < 9; i++) {                                    // streaks running down
      const y = top + Math.floor(mod(t * 26 + i * 17 + hash(i + x) * 9, POOL - top));
      rect(ctx, i % 3 ? '#c85c2c' : '#7c2818', fx + (i * 3) % w + Math.round(Math.sin(y * 0.23 + x)), y0 + y, 1, 3);
    }
    for (let i = 0; i < 4; i++) {                                    // splashes and shimmer
      const f = (t * 1.3 + i / 4) % 1;
      rect(ctx, '#c85c2c', Math.round(fx + w / 2 + (i - 1.5) * (3 + f * 6)), Math.round(y0 + POOL - 1 - 5 * f * (1 - f) * 2));
      rect(ctx, '#c05c2c', fx - 6 + Math.floor(mod(i * 7 + t * 4, w + 10)), y0 + POOL + 1, 3, 1);
    }
  }
}

// ── near: crust of cooled lava, rocks, vents, bones ───────
const GROUND = 30, VENTS = [96, 372, 540];
const crust = (x, P) => GROUND + Math.round(2 * wave(x, P, 3, 1) + 2 * jag(x, P, 17, 0.6));

function paintNear(k) {
  const { g, P, pal, sunDir } = k, fill = hexRgb(pal.near.fill), top = hexRgb(pal.near.top), deep = [16, 3, 8], ember = [96, 24, 14];
  k.pixels((x, y) => {
    const dy = y - crust(x, P);
    if (dy < 0) return null;
    if (dy === 0) return top;
    // Ropy folds; below them (seen in pits) a deep red-black with a faint glow at the bottom.
    let c = fill;
    const fold = mod(dy + 3 * wave(x, P, 9, 2) + 5 * noise(x, y, 16, 5), 8);
    if (dy < 26) { if (fold < 1) c = mixRgb(fill, deep, 0.45); else if (fold < 2) c = mixRgb(fill, top, 0.45); }
    const depth = clamp01((dy - 8) / 44) * 3, step = Math.floor(depth) + (depth % 1 > bayer(x, y) ? 1 : 0);
    if (step) c = mixRgb(c, deep, step / 3);
    return bayer(x, y) < clamp01((dy - 54) / 34) * (0.5 + 0.5 * noise(x, y, 24, 9)) ? mixRgb(c, ember, 0.55) : c;
  });
  const put = (x, draw) => k.wrap(() => draw(x, crust(mod(x, P), P)));
  for (let i = 0; i < 9; i++) put(20 + i * 71 + Math.floor(hash(i + 20) * 30), (x, y) => {   // glowing cracks
    let cy = y + 3;
    for (let j = 0; j < 16; j++) {
      cy += Math.round((hash(i * 31 + j) - 0.45) * 2);
      rect(g, j > 4 && j < 11 ? '#8c3018' : '#5c1c14', x + j, cy);
      if (j === 7) rect(g, '#5c1c14', x + j, cy + 1, 1, 3);
    }
  });
  const spike = (x, h) => put(x, (px, y) => {
    for (let r = 0; r < h; r++) {
      const l = Math.round(r * 0.3), rt = Math.round(r * 0.55);
      rect(g, ROCK, px - l, y - h + r, l + rt + 1, 3); rect(g, BLACK, px + 1, y - h + r, rt, 3); rect(g, RIM, sunDir > 0 ? px + rt : px - l, y - h + r);
    }
  });
  [[40, 9], [47, 5], [206, 7], [214, 12], [222, 6], [452, 8], [610, 10], [618, 5]].forEach(([x, h]) => spike(x, h));
  for (const x of VENTS) put(x, (px, y) => {                          // vents
    for (let r = 0; r < 5; r++) rect(g, r ? ROCK : RIM, px - 3 - r, y - 4 + r, 7 + 2 * r, 1);
    rect(g, '#8c3018', px - 1, y - 4, 3, 1);
  });
  put(286, (x, y) => {                                                // ribs of some big beast
    const bone = '#6c5050', shade = '#442c30';
    for (let i = 0; i < 5; i++) {
      const rx = x + i * 6, rh = 11 - Math.abs(i - 1) * 2;
      for (let r = 0; r < rh; r++) rect(g, r < rh - 3 ? bone : shade, rx + Math.round(4 * Math.sin(r / rh * 2.2)), y - rh + r + 1, 1, 1);
    }
    rect(g, shade, x - 2, y - 1, 34, 2);
    rect(g, bone, x - 9, y - 7, 5, 1); rect(g, bone, x - 10, y - 6, 7, 4); rect(g, bone, x - 15, y - 3, 6, 2); rect(g, BLACK, x - 8, y - 5, 2, 2);
    rect(g, bone, x - 4, y - 10, 1, 3); rect(g, bone, x - 3, y - 11, 2, 1); for (let i = 0; i < 4; i++) rect(g, bone, x - 14 + i * 2, y - 1);
  });
  for (const [x, h] of [[488, 18], [506, 9]]) put(x, (px, y) => {     // posts of a burnt bridge
    rect(g, '#381c1c', px, y - h, 4, h + 2); rect(g, '#5c3028', sunDir > 0 ? px + 3 : px, y - h, 1, h); rect(g, BLACK, px, y - h, 2, 2); rect(g, BLACK, px, y - h + 6, 4, 1);
  });
  put(492, (x, y) => { for (let i = 0; i < 12; i++) rect(g, '#381c1c', x + i, y - 15 + Math.round(i * i / 14), 1, 2); });   // hanging rope
}

function liveNear(ctx, k, x0, y0, t) {
  for (const v of VENTS) {
    const x = x0 + v;
    if (x < -20 || x > W + 10) continue;
    for (let i = 0; i < 4; i++) {
      const f = (t * 0.35 + i / 4) % 1;
      ctx.globalAlpha = 0.3 * (1 - f);
      puff(ctx, '#c09890', Math.round(x + f * 8 + Math.sin(f * 6 + v)), Math.round(y0 + crust(v, k.P) - 6 - f * 20), 2 + Math.round(f * 2));
    }
  }
  ctx.globalAlpha = 1;
}

// ── sky life: ash bands, far lightning, bats ──────────────
function sky(ctx, t, camPx) {
  for (let b = 0; b < 3; b++) {                                      // thin bands of drifting ash
    const y = 22 + b * 24, shift = camPx * 0.03 + t * (4 + b * 2);
    ctx.globalAlpha = 0.3;
    for (let i = 0; i < 14; i++) {
      const x = Math.round(mod(i * 37 + hash(b * 20 + i) * 30 - shift, 520) - 60), w = 16 + Math.floor(hash(b * 20 + i + 7) * 36);
      if (x < W && x + w > 0) rect(ctx, '#1c080c', x, y + Math.round(5 * Math.sin(i * 0.9 + b)), w, 1 + (i % 3 === 0));
    }
  }
  const lap = Math.floor(t / 11), p = t - lap * 11;                   // distant heat lightning: small and soft
  if (p < 0.5) {
    let x = 30 + Math.floor(hash(lap + 4) * (W - 60)), y = 14;
    ctx.globalAlpha = 0.45 * (1 - p * 2);
    for (let i = 0; i < 9; i++) {
      const nx = x + Math.round((hash(lap * 9 + i) - 0.5) * 12);
      rect(ctx, '#ffc8a8', Math.min(x, nx), y, Math.abs(nx - x) + 1, 1); rect(ctx, '#ffc8a8', nx, y, 1, 4);
      x = nx; y += 4;
    }
  }
  ctx.globalAlpha = 1;
  const flight = Math.floor(t / 19), q = t - flight * 19;            // a few bats
  for (let i = 0; i < 4; i++) {
    const x = Math.round(W + 12 - q * 34 + i * 17 + hash(i + 60) * 8), y = Math.round(40 + hash(flight + i) * 34 + 4 * Math.sin(t * 3 + i * 2));
    if (x < -6 || x > W + 6) continue;
    const up = Math.sin(t * 13 + i * 1.7) > 0 ? -1 : 1;
    rect(ctx, '#14060a', x, y, 2, 2); rect(ctx, '#14060a', x - 2, y + (up < 0 ? 0 : 1), 2, 1); rect(ctx, '#14060a', x + 2, y + (up < 0 ? 0 : 1), 2, 1);
    rect(ctx, '#14060a', x - 4, y + up, 2, 1); rect(ctx, '#14060a', x + 4, y + up, 2, 1);
  }
}

// ── foreground silhouettes ────────────────────────────────
const DARK = '#100508', DARK2 = '#2a1014';
const fore = [
  { w: 44, h: 18, paint(g) {                                         // jagged rocks
    for (const [cx, h, s] of [[10, 13, 0.6], [22, 18, 0.5], [34, 9, 0.9]]) for (let r = 0; r < h; r++) {
      const l = Math.round(r * s * 0.7), rt = Math.round(r * s);
      rect(g, DARK, cx - l, 18 - h + r, l + rt + 1, 1); rect(g, DARK2, cx + rt, 18 - h + r);
    }
  } },
  { w: 34, h: 24, paint(g) {                                         // dead branch
    for (let y = 0; y < 22; y++) rect(g, DARK, 14 + Math.round(Math.sin(y * 0.18) * 3), 23 - y, y < 10 ? 3 : 2, 1);
    for (let i = 0; i < 12; i++) { rect(g, DARK, 15 - i, 14 - Math.round(i * 0.7), 2, 2); if (i < 10) rect(g, DARK, 17 + i, 9 - Math.round(i * 0.8), 1, 2); }
    rect(g, DARK, 7, 4, 1, 5); rect(g, DARK, 24, 1, 1, 4); rect(g, DARK2, 16, 14, 1, 9); rect(g, DARK, 8, 21, 18, 3);
  } },
  { w: 34, h: 22, paint(g) {                                         // basalt columns
    [[0, 12], [7, 1], [15, 6], [23, 14]].forEach(([x, y]) => { rect(g, DARK, x, y, 9, 22 - y); rect(g, DARK2, x + 1, y, 7, 1); rect(g, DARK2, x + 8, y + 1, 1, 21 - y); });
  } },
];

// ── things buried in the rock ─────────────────────────────
const stones = [
  { w: 46, h: 20, paint(g) {                                         // a thin cooled vein
    for (let x = 0; x < 46; x++) {
      const y = Math.round(9 + 4 * Math.sin(x * 0.17) + hash(x >> 2) * 3);
      rect(g, '#5c545c', x, y - 1); rect(g, x % 11 < 6 ? '#90645c' : '#846064', x, y);
      if (x > 18 && x < 30) rect(g, '#846064', x, y + Math.round((x - 18) * 0.6));
    }
  } },
  { w: 20, h: 14, paint(g) {                                         // geode
    blob(g, [[9, 7, 6.6], [11, 7, 6.6]], ['#585862', '#64646e', '#8a8a92'], -1);
    rect(g, '#4a4654', 6, 4, 9, 7); rect(g, '#4a4654', 8, 3, 5, 9);
    for (const [x, y] of [[7, 5], [10, 4], [13, 6], [8, 9], [12, 9]]) { rect(g, '#9c90b0', x, y, 1, 2); rect(g, '#bcb0cc', x, y); }
  } },
  { w: 34, h: 18, paint(g) {                                         // skull of a dinosaur
    const a = '#9c9890', b = '#605c60';
    rect(g, a, 14, 1, 14, 3); rect(g, a, 10, 3, 22, 7); rect(g, a, 2, 6, 12, 5); rect(g, a, 1, 8, 2, 3); rect(g, b, 30, 9, 3, 4);
    rect(g, b, 22, 3, 5, 5); rect(g, b, 14, 5, 3, 3); rect(g, b, 4, 7, 2, 1);
    for (let x = 3; x < 22; x += 3) rect(g, a, x, 11, 1, 2);
    rect(g, a, 6, 14, 20, 2); rect(g, a, 24, 12, 5, 3); rect(g, b, 6, 16, 20, 1);
  } },
  { w: 22, h: 14, paint(g) {                                         // obsidian shards
    for (const [x, y, h] of [[3, 4, 9], [10, 1, 11], [17, 6, 6]]) for (let r = 0; r < h; r++) {
      const hw = Math.min(r >> 1, (h - r) >> 0, 3);
      rect(g, '#46424e', x - hw + (r >> 2), y + r, 2 * hw + 1, 1); rect(g, '#9896a4', x - hw + (r >> 2), y + r);
    }
  } },
  { w: 24, h: 13, paint(g) {                                         // crystal pocket
    blob(g, [[8, 8, 5], [15, 8, 5]], ['#54505c', '#5c5864', '#66626c'], -1);
    for (const [x, h] of [[6, 4], [9, 7], [13, 5], [16, 3]]) { rect(g, '#8ca0a8', x, 11 - h, 2, h); rect(g, '#b4c4c8', x, 11 - h, 1, h - 1); rect(g, '#b4c4c8', x, 10 - h); }
  } },
];
const finds = [...stones, ...stones.filter((_, i) => i !== 2)];          // skulls are rare
const buried = { rock: finds, asphalt: finds };

export const volcano = {
  layers: [
    { period: 640, top: 20, factor: 0.08, paint: paintFar, live: liveFar },
    { period: 768, top: 62, factor: 0.22, head: 24, paint: paintMid, live: liveMid },
    { period: 640, top: 105, factor: 0.5, paint: paintNear, live: liveNear },
  ],
  clouds: { kind: 'bank', count: 5 },
  sky, fore, buried,
};
