// World 3, Χιόνια: sharp high peaks, pine slopes with a ski lift, a cabin by a frozen lake, snowdrifts.
// See parallax.js for what a scene is made of.

import { TAU, W, bayer, blob, clamp01, hexRgb, mixRgb, mod, noise, rect } from '../pixels.js';
import { hash } from '../hash.js';

const wave = (x, P, k, ph) => Math.sin(TAU * k * x / P + ph);

// ── far: two ranges of jagged peaks, the rear one paler ───
// Summits [x, y, run]: `run` px sideways per px of fall (small = steep).
const REAR = [[30, 26, 1.5], [128, 10, 1.1], [196, 30, 1.3], [292, 16, 1.0], [398, 28, 1.4], [470, 8, 1.15], [566, 22, 1.2]];
const FRONT = [[82, 40, 1.5], [234, 30, 1.1], [352, 48, 1.7], [432, 42, 1.3], [528, 36, 1.2], [622, 50, 1.6]];

// The summit that is highest at column x, and how high its flank is there.
function summit(list, x, P, seed) {
  let best = null, top = Infinity;
  for (const [sx, sy, run] of list) {
    const dx = mod(x - sx + P / 2, P) - P / 2, y = sy + Math.abs(dx) / run;
    if (y < top) { top = y; best = { sy, dx }; }
  }
  const jag = (noise(x, seed, 8, seed) - 0.5) * 7 + (noise(x, seed, 4, seed + 1) - 0.5) * 3;
  return { ...best, top: Math.round(top + jag * clamp01(Math.abs(best.dx) / 10)) };
}

function paintFar(k) {
  const { P, pal, sunDir } = k, sky = hexRgb(pal.sky[1]);
  const snow = hexRgb(pal.caps), shadeSnow = hexRgb(pal.far.top), rock = hexRgb(pal.far.fill), darkRock = mixRgb(rock, [30, 40, 86], 0.35);
  const ranges = [[FRONT, 71, 0.08], [REAR, 37, 0.5]].map(([list, seed, fade]) =>
    ({ cols: Array.from({ length: P }, (_, x) => summit(list, x, P, seed)), seed, fade }));
  k.pixels((x, y) => {
    const range = ranges.find(r => y >= r.cols[x].top);
    if (!range) return y > 66 ? mixRgb(shadeSnow, sky, 0.4) : null;
    const { sy, dx, top } = range.cols[x], { seed, fade } = range, dy = y - sy;
    // The ridge falls from the summit in a crooked line; one side of it is lit, the other shaded.
    const ridge = -sunDir * dy * 0.28 + (noise(y, seed, 6, seed + 2) - 0.5) * 9;
    const lit = (dx - ridge) * sunDir > 0;
    // Rock ribs run down the faces, more of them the further from the summit.
    const u = x - Math.round(y * (dx < ridge ? -0.7 : 0.7));
    const bare = noise(u, y * 0.22, 5, seed + 3) * 0.75 + noise(x, y, 3, seed + 4) * 0.25 + clamp01((dy - 8) / 40) * 0.34;
    let c = bare > 0.71 ? (lit ? rock : darkRock) : lit ? snow : shadeSnow;
    if (y === top && lit) c = snow;
    const haze = fade + clamp01((y - 40) / 34) * 0.55;
    c = mixRgb(c, sky, Math.min(0.85, haze));
    return bayer(x, y) < clamp01((y - 56) / 22) ? mixRgb(c, sky, 0.3) : c;
  });
}

// ── middle: snow slopes, pines, ski lift, cabin, lake ─────
const LAKE = 582, HALF = 70, SHORE = 41, CABIN = 470;
const bump = (x, at, w) => Math.exp(-(((x - at) / w) ** 2));
const slope = (x, P) => {
  const y = 46 + 4 * wave(x, P, 3, 1) + 2 * wave(x, P, 7, 0.5) - 20 * bump(x, 236, 74) - 8 * bump(x, 716, 46);
  const flat = clamp01((HALF + 26 - Math.abs(x - LAKE)) / 26);        // level ground around the lake
  return y + (SHORE - y) * flat;
};
// Ski lift pylons [x, height]; the cable runs over their tops.
const PYLONS = [[44, 17], [104, 20], [166, 22], [232, 15]];
const PINE = ['#24486a', '#356080'];

function paintMid(k) {
  const { g, P, pal, sunDir } = k, fill = hexRgb(pal.mid.fill), top = hexRgb(pal.mid.top), shadow = mixRgb(fill, [50, 80, 140], 0.28);
  const ys = Array.from({ length: P }, (_, x) => Math.round(slope(x, P)));
  k.pixels((x, y) => {
    const dy = y - ys[x];
    if (dy < 0) return null;
    if (dy < 2) return top;
    // Folds in the snow: long slanting shadows, lit on the sun's side.
    const fold = noise(x - sunDir * dy * 1.6, dy * 0.4, 24, 9) + (bayer(x, y) - 0.5) * 0.12;
    const tilt = (ys[mod(x + 4, P)] - ys[mod(x - 4, P)]) * sunDir;
    let c = fold > 0.66 || (tilt < -2 && dy < 9 + bayer(x, y) * 5) ? shadow : fold < 0.34 || (tilt > 1 && dy < 7) ? mixRgb(fill, top, 0.6) : fill;
    return bayer(x, y) < clamp01((y - 72) / 30) * 0.7 ? shadow : c;
  });
  lake(g, pal);

  const things = [];   // drawn from the back (small y) to the front
  const at = (x, down, draw) => things.push({ x: mod(x, P), y: ys[mod(x, P)] + down, draw });
  // Groups of trees: [x, depth, kind] with t tall, s short, l snow-laden, b bare.
  const woods = '6,3,t 18,9,s 30,4,l 66,16,s 77,20,t 90,17,l 138,20,l 150,15,s 196,19,t 208,23,s 262,3,l 275,9,t 288,4,s 300,14,l 314,6,t 327,18,s 372,5,b 384,12,t 397,3,l 410,9,s 424,5,t 438,13,l 508,1,s 520,0,t 645,1,l 657,6,t 669,2,s 693,7,b 706,3,t 720,12,l 733,5,s 748,10,t 760,2,l';
  for (const spec of woods.split(' ')) {
    const [x, down, kind] = spec.split(',');
    at(+x, +down, kind === 'b' ? snag : (g2, px, y, sun) => pine(g2, px, y, sun, kind));
  }
  at(CABIN, 6, cabin);
  things.sort((a, b) => a.y - b.y);
  for (const o of things) k.wrap(() => o.draw(g, o.x, o.y, sunDir));

  // Lift: pylons, the two cables and a station at each end.
  k.cable = PYLONS.map(([x, h]) => [x, ys[x] + 3 - h]);
  for (const [x, h] of PYLONS) {
    const y = ys[x] + 3;
    rect(g, '#46587c', x - 1, y - h, 2, h); rect(g, '#7c90b4', x + (sunDir > 0 ? 0 : -1), y - h, 1, h); rect(g, '#46587c', x - 4, y - h - 1, 9, 2); rect(g, '#f2f8ff', x - 2, y - 1, 5, 2);
  }
  for (const d of [-3, 4]) for (let x = PYLONS[0][0]; x <= PYLONS.at(-1)[0]; x++) rect(g, '#52648a', x + d, Math.round(cableY(k.cable, x)));
  for (const [x] of [PYLONS[0], PYLONS.at(-1)]) {
    const y = ys[x] + 4;
    rect(g, '#6a5668', x - 9, y - 9, 18, 9); rect(g, '#4a3c56', x - (sunDir > 0 ? 9 : -5), y - 9, 4, 9); rect(g, '#243050', x - 3, y - 6, 6, 6);
    rect(g, '#f4faff', x - 11, y - 12, 22, 3); rect(g, '#bcd0ea', x - 11, y - 9, 22, 1);
  }
  k.smoke = { x: CABIN + 9, y: ys[CABIN] + 6 - 27 };
}

const cableY = (cable, x) => {
  let i = 0;
  while (i < cable.length - 2 && x > cable[i + 1][0]) i++;
  const [ax, ay] = cable[i], [bx, by] = cable[i + 1];
  return ay + (by - ay) * (x - ax) / (bx - ax);
};

function pine(g, x, y, sunDir, kind) {
  const [tiers, rows, spread] = { t: [5, 6, 0.55], s: [3, 5, 0.75], l: [3, 6, 0.85] }[kind];
  rect(g, '#3c3048', x - 1, y - 4, 2, 4);
  for (let i = tiers - 1, base = y - 3; i >= 0; i--, base -= rows - 2) {   // lowest tier first
    for (let r = 0; r < rows; r++) {
      const hw = Math.max(0, Math.round((r + (tiers - 1 - (tiers - 1 - i))) * spread + (i === 0 ? 0 : 0.6)));
      const yy = base - rows + 1 + r;
      for (let dx = -hw; dx <= hw; dx++) {
        const sunny = dx * sunDir >= 0, edge = Math.abs(dx) >= hw - 1;
        const snowy = kind === 'l' ? r < rows - 2 || (edge && sunny) : r < 2 || (sunny && edge && r < rows - 1);
        rect(g, snowy ? (sunny ? '#f4faff' : '#b4c8e8') : PINE[sunny ? 1 : 0], x + dx, yy);
      }
    }
  }
}
function snag(g, x, y, sunDir) {                                    // bare, frozen trunk
  rect(g, '#4a3c50', x - 1, y - 21, 2, 21); rect(g, '#786478', x + (sunDir > 0 ? 0 : -1), y - 21, 1, 21); rect(g, '#f4faff', x - 1, y - 22, 2, 1);
  for (const [h, d, n] of [[17, -1, 5], [13, 1, 6], [8, -1, 3]]) for (let i = 1; i <= n; i++) {
    const px = x + d * i - (d < 0 ? 1 : 0), py = y - h - (i >> 1);
    rect(g, '#4a3c50', px, py); rect(g, '#dceaf8', px, py - 1);
  }
}

function cabin(g, x, y, sunDir) {
  const l = x - 17;
  for (let r = 0; r < 14; r++) rect(g, r % 3 === 2 ? '#4a2c34' : '#8c5844', l, y - 1 - r, 34, 1);          // logs
  for (let r = 0; r < 14; r += 3) for (const ex of [l - 2, l + 34]) rect(g, '#b07c5c', ex, y - 2 - r, 2, 2);
  for (let r = 0; r < 12; r++) {                                    // gabled roof under thick snow
    const hw = 21 - Math.round(r * 1.6), yy = y - 15 - r;
    rect(g, r < 2 ? '#5a3438' : '#f4faff', x - hw, yy, 2 * hw + 1, 1);
    if (r >= 2) rect(g, '#bcd0ec', sunDir > 0 ? x - hw : x + hw - 5, yy, 6, 1);
  }
  rect(g, '#6c6478', x + 7, y - 26, 5, 9); rect(g, '#8c8498', x + (sunDir > 0 ? 10 : 7), y - 26, 2, 9); rect(g, '#f4faff', x + 6, y - 28, 7, 2);
  for (const wx of [l + 4, l + 24]) {
    g.globalAlpha = 0.3; rect(g, '#ffb860', wx - 2, y - 12, 10, 10); g.globalAlpha = 1;
    rect(g, '#3c2430', wx - 1, y - 11, 8, 8); rect(g, '#ffc468', wx, y - 10, 6, 6); rect(g, '#ffe4a0', wx, y - 10, 3, 3); rect(g, '#7c4434', wx + 3, y - 10, 1, 6); rect(g, '#f4faff', wx - 1, y - 3, 8, 1);
  }
  rect(g, '#3c2430', x - 4, y - 11, 8, 11); rect(g, '#6c3c30', x - 3, y - 10, 6, 10); rect(g, '#e0a860', x + 1, y - 5);
  rect(g, '#f4faff', l - 4, y - 1, 42, 2);
  for (let i = 0; i < 4; i++) rect(g, '#b07c5c', l - 10 + (i % 2) * 3, y - 2 - 2 * (i >> 1), 2, 2);      // woodpile
}

// Frozen lake: rows of ice narrowing to both shores, with cracks, streaks and a jetty.
function lake(g, pal) {
  const y0 = SHORE + 3, rows = 15;
  for (let r = 0; r < rows; r++) {
    const hw = Math.round(HALF * Math.sqrt(1 - ((r - 7) / 8.2) ** 2) + noise(r, 3, 2, 55) * 8 - 4);
    rect(g, r < 2 ? '#5c84b8' : r < 6 ? '#78a8d0' : '#8cbcdc', LAKE - hw, y0 + r, 2 * hw, 1);
    rect(g, pal.mid.top, LAKE - hw - 3, y0 + r, 3, 1); rect(g, pal.mid.top, LAKE + hw, y0 + r, 3, 1);
    if (r === rows - 1) rect(g, pal.mid.top, LAKE - hw, y0 + rows, 2 * hw, 1);
  }
  for (let i = 0; i < 16; i++) rect(g, i % 3 ? '#b4dcf0' : '#e0f4ff', LAKE - 52 + Math.floor(hash(i + 60) * 94), y0 + 3 + Math.floor(hash(i + 90) * 10), 3 + Math.floor(hash(i + 120) * 9), 1);
  for (let i = 0; i < 26; i++) rect(g, '#5c88bc', LAKE + 10 + i, y0 + 11 - (i >> 2) + (i > 14 ? i - 14 >> 1 : 0));   // crack
  const jx = LAKE - 66;                                             // jetty
  for (let x = jx; x < jx + 42; x += 9) { rect(g, '#43303c', x + 2, y0 + 8, 2, 5); rect(g, '#5c84b8', x + 1, y0 + 13, 4, 1); }
  rect(g, '#a87c60', jx, y0 + 6, 42, 2); rect(g, '#6c4844', jx, y0 + 8, 42, 1);
  for (let x = jx; x < jx + 42; x += 4) rect(g, '#6c4844', x, y0 + 6, 1, 2);
  rect(g, '#6c4844', jx + 40, y0 + 1, 2, 7); rect(g, '#f4faff', jx + 40, y0, 2, 1); rect(g, '#f4faff', jx + 8, y0 + 5, 14, 1);
}

function liveMid(ctx, k, x0, y0, t) {
  // Chairs go up on one cable and come down on the other.
  const first = k.cable[0][0], length = k.cable.at(-1)[0] - first, gap = length / 5;
  if (x0 + first < W + 8 && x0 + first + length > -8) for (const [d, dir] of [[-3, 1], [4, -1]]) for (let i = 0; i < 5; i++) {
    const at = first + mod(i * gap + dir * t * 6, length), x = Math.round(x0 + at + d), y = Math.round(y0 + cableY(k.cable, at));
    rect(ctx, '#33446a', x, y, 1, 6); rect(ctx, '#33446a', x - 2, y + 6, 5, 1); rect(ctx, '#33446a', x - 2, y + 3, 1, 3);
    if (hash(i * 3 + d + 20) > 0.45) { rect(ctx, i % 2 ? '#b8506c' : '#3c7c9c', x - 1, y + 3, 2, 3); rect(ctx, '#e8c0a8', x - 1, y + 2, 2, 1); }
  }
  const sx = x0 + k.smoke.x, sy = y0 + k.smoke.y;                    // chimney smoke
  if (sx > -30 && sx < W + 10) for (let i = 0; i < 7; i++) {
    const f = (t * 0.16 + i / 7) % 1, s = 3 + Math.floor(f * 3);
    ctx.globalAlpha = 0.8 * (1 - f) + 0.15;
    rect(ctx, f < 0.35 ? '#54506c' : '#6c6888', Math.round(sx - 1 + f * 14 + 2 * Math.sin(f * 8 + i)), Math.round(sy - f * 24), s, s - 1);
  }
  ctx.globalAlpha = 1;
}

// ── near: drifts with bushes, fence, snowman and sledge ───
const drift = (x, P) => 24 + 3.5 * wave(x, P, 3, 2) + 2 * wave(x, P, 7, 0.3);

function paintNear(k) {
  const { g, P, pal, sunDir } = k, fill = hexRgb(pal.near.fill), top = hexRgb(pal.near.top), shadow = mixRgb(fill, [40, 66, 130], 0.3), deep = [22, 38, 80];
  const ys = Array.from({ length: P }, (_, x) => Math.round(drift(x, P)));
  k.pixels((x, y) => {
    const dy = y - ys[x];
    if (dy < 0) return null;
    let c = dy < 2 || (dy < 6 && bayer(x, y) < 0.7 - dy * 0.1) ? top : fill;
    // Lower drifts in front, each with a lit crest and a blue hollow behind it.
    for (const [base, k1, ph] of [[13, 5, 1], [27, 4, 4]]) {
      const d = dy - base - Math.round(4 * wave(x, P, k1, ph) + 2 * wave(x, P, 11, ph));
      if (d < 0 && d > -6 && bayer(x, y) < 1 + d / 6) c = shadow;
      else if (d >= 0 && d < 3 && bayer(x, y) < 1 - d / 3) c = mixRgb(fill, top, 0.6);
    }
    const depth = clamp01((dy - 22) / 76) * 3, step = Math.floor(depth) + (depth % 1 > bayer(x, y) ? 1 : 0);   // pits get darker downwards
    return step ? mixRgb(c, deep, step * 0.24) : c;
  });
  const put = (x, draw) => k.wrap(() => draw(x, ys[mod(x, P)]));
  [[30, 6], [44, 4], [196, 7], [356, 5], [369, 7], [505, 5], [618, 6]].forEach(([x, r], i) => put(x, (px, y) => {   // bushes under snow
    blob(g, [[px - r, y - r * 0.3, r * 0.8], [px + r, y - r * 0.2, r * 0.7], [px, y - r * 0.7, r]], ['#22405c', '#30566c', '#44707c', '#c4dcf4'], sunDir);
    for (let b = 0; b < 4; b++) rect(g, '#c04058', px - r + Math.floor(hash(i * 9 + b) * 2 * r), y - 1 - Math.floor(hash(i * 9 + b + 50) * r), 2, 1);
    rect(g, '#d0e4f8', px - r - 3, y + 1, 2 * r + 7, 2);
  }));
  for (const [a, b] of [[74, 152], [398, 476]]) k.wrap(() => {       // fence, half buried
    for (let x = a; x < b; x++) for (const h of [7, 3]) {
      const y = Math.round(ys[a] + (ys[b] - ys[a]) * (x - a) / (b - a) + 2 * Math.sin((x - a) * 0.08)) - h;
      if (y < ys[x]) { rect(g, '#8c6c70', x, y); rect(g, '#584458', x, y + 1); }
    }
    for (let x = a; x <= b; x += 13) {
      const h = 9 + Math.floor(hash(x) * 3);
      rect(g, '#74586c', x - 1, ys[x] - h, 3, h + 1); rect(g, '#4c3a54', x + (sunDir > 0 ? -1 : 1), ys[x] - h, 1, h + 1); rect(g, '#e8f4ff', x - 1, ys[x] - h - 1, 3, 1);
      rect(g, '#d0e4f8', x - 4, ys[x], 9, 2);
    }
  });
  put(268, (x, y) => {                                              // snowman
    const tones = ['#7c9cc8', '#a4c0e4', '#c8dcf4', '#e0eefc'];
    blob(g, [[x, y - 5, 7]], tones, sunDir); blob(g, [[x, y - 14, 5]], tones, sunDir);
    rect(g, '#8c3448', x - 4, y - 11, 9, 2); rect(g, '#8c3448', x + 2, y - 9, 2, 4);
    rect(g, '#242c48', x - 2, y - 16); rect(g, '#242c48', x + 1, y - 16); rect(g, '#c87048', x - 1, y - 14, 4, 1);
    rect(g, '#242c48', x - 5, y - 19, 11, 1); rect(g, '#242c48', x - 3, y - 24, 7, 5); rect(g, '#8c3448', x - 3, y - 21, 7, 1);
    for (let i = 0; i < 6; i++) { rect(g, '#4c3a54', x - 7 - i, y - 7 - (i >> 1)); rect(g, '#4c3a54', x + 7 + i, y - 8 - i); }
  });
  put(322, (x, y) => {                                              // wooden sledge with a curled runner
    rect(g, '#402c44', x - 11, y - 1, 21, 1); rect(g, '#402c44', x + 10, y - 2); rect(g, '#402c44', x + 11, y - 5, 1, 3); rect(g, '#402c44', x + 9, y - 6, 2, 1);
    for (const dx of [-8, -1, 6]) rect(g, '#584458', x + dx, y - 5, 2, 4);
    rect(g, '#a86458', x - 11, y - 7, 20, 2); rect(g, '#c88c74', x - 11, y - 7, 20, 1);
  });
  put(548, (x, y) => {                                              // signpost
    rect(g, '#4c3a54', x, y - 21, 2, 22);
    for (const [dy, d] of [[-21, 1], [-15, -1]]) {
      const l = d > 0 ? x - 5 : x - 8;
      rect(g, '#8c6c70', l, y + dy, 14, 5); rect(g, '#8c6c70', d > 0 ? l + 14 : l - 1, y + dy + 1, 1, 3); rect(g, '#40304c', l + 3, y + dy + 2, 8, 1); rect(g, '#e8f4ff', l, y + dy - 1, 14, 1);
    }
    rect(g, '#d0e4f8', x - 4, y, 10, 2);
  });
  for (let i = 0; i < 40; i++) {                                    // glints and dry stalks
    const x = Math.floor(hash(i + 300) * P);
    put(x, (px, y) => i % 3 ? rect(g, '#d0e4f8', px, y + 5 + Math.floor(hash(i + 340) * 14)) : rect(g, '#584c70', px, y - 3 + (i % 2), 1, 4));
  }
}

// ── sky life: aurora, a few birds or a small plane ────────
const AURORA = ['#7cf0c0', '#68d8e0', '#a8a0f0'];
function sky(ctx, t) {
  // Two curtains of rays: a bright wavy lower hem fading upwards in steps.
  for (let i = 0; i < 48; i++) {
    const u = i / 48, strength = Math.sin(u * 4 * Math.PI + t * 0.17) * 0.7 + Math.sin(u * 14 * Math.PI - t * 0.4) * 0.3;
    if (strength < -0.3) continue;
    const x = i * 8, hem = Math.round(36 + 11 * Math.sin(u * TAU + t * 0.11) + 5 * Math.sin(u * 3 * TAU - t * 0.3));
    const a = 0.12 + 0.13 * (strength + 0.3), tall = 24 + Math.floor(hash(i + 40) * 14 + 4 * Math.sin(t * 0.8 + i));
    ctx.fillStyle = AURORA[mod(Math.floor(u * 4 + t * 0.05), 3)];
    ctx.globalAlpha = Math.min(0.7, a * 1.8); ctx.fillRect(x, hem - 2, 8, 2);
    ctx.globalAlpha = a; ctx.fillRect(x, hem - 9, 8, 7);
    ctx.globalAlpha = a * 0.4; ctx.fillRect(x + 2, hem - tall, 4, tall - 9);
  }
  ctx.globalAlpha = 1;
  const lap = Math.floor(t / 26), p = t - lap * 26, y = 42 + Math.floor(hash(lap + 7) * 18);
  if (lap % 2) {                                                     // small plane with a short trail
    const x = Math.round(p * 20 - 20);
    if (x > W + 30) return;
    ctx.globalAlpha = 0.5; rect(ctx, '#ffffff', x - 30, y, 24, 1); ctx.globalAlpha = 1;
    rect(ctx, '#3c4c74', x - 4, y, 9, 1); rect(ctx, '#3c4c74', x - 4, y - 2, 2, 2); rect(ctx, '#3c4c74', x, y + 1, 3, 1);
    if (t % 1.2 < 0.2) rect(ctx, '#ff6a60', x + 4, y - 1);
    return;
  }
  for (let i = 0; i < 5; i++) {
    const x = Math.round(W + 10 - p * 26 + Math.abs(i - 2) * 8), by = Math.round(y + (i - 2) * 4 + Math.sin(t * 1.3 + i));
    if (x < -4 || x > W + 4) continue;
    const up = Math.sin(t * 8 + i * 1.9) > 0 ? -1 : 1;
    rect(ctx, '#34446c', x, by, 2, 1); rect(ctx, '#34446c', x - 1, by + up); rect(ctx, '#34446c', x + 2, by + up);
  }
}

// ── foreground silhouettes: pine tips, frozen grass, rock ─
const DARK = '#14284c', DARK2 = '#213c68', FROST = '#6c8cbc';
const fore = [
  { w: 36, h: 24, paint(g) {
    for (const [x, h] of [[9, 18], [20, 23], [29, 13]]) for (let r = 0; r < h; r++) {
      const hw = Math.min(8, ((r % 5) + Math.floor(r / 5) * 2 + 1) >> 1), y = 24 - h + r;
      rect(g, DARK, x - hw, y, 2 * hw + 1, 1);
      if (r % 5 === 4) { rect(g, DARK2, x - hw, y, hw, 1); rect(g, FROST, x + 1, y, hw, 1); }
    }
  } },
  { w: 44, h: 20, paint(g) {
    for (let i = 0; i < 22; i++) {
      const x = 8 + Math.floor(hash(i + 700) * 28), h = 7 + Math.floor(hash(i + 730) * 12), lean = hash(i + 760) - 0.5;
      for (let y = 0; y < h; y++) rect(g, y === h - 1 ? FROST : i % 3 ? DARK : DARK2, Math.round(x + lean * y * y * 0.035), 19 - y);
    }
  } },
  { w: 44, h: 18, paint(g) {
    blob(g, [[11, 15, 9], [30, 14, 11], [21, 12, 9]], [DARK, DARK, DARK2], 1);
    for (let x = 6; x < 39; x++) {
      const y = Array.from({ length: 18 }, (_, i) => i).find(i => g.getImageData(x, i, 1, 1).data[3]);
      if (y !== undefined && y < 10) { rect(g, FROST, x, y, 1, 2 + (hash(x + 20) > 0.6 ? 1 : 0)); rect(g, '#a4c0e4', x, y); }
    }
  } },
];

// ── things buried under the snow and ice ──────────────────
// Faint: a shade darker and a shade lighter than the ground they lie in.
const finds = (dim, lit) => [
  { w: 22, h: 11, paint(g) {                                        // fish frozen mid-swim
    for (let x = 0; x < 13; x++) { const hw = Math.round(4 * Math.sin(Math.PI * (x + 1) / 14)); rect(g, dim, 3 + x, 5 - hw, 1, 2 * hw + 1); }
    for (let i = 0; i < 5; i++) rect(g, dim, 15 + i, 5 - i, 1, 2 * i + 1);
    rect(g, lit, 6, 4, 1, 1); rect(g, lit, 5, 3, 8, 1);
  } },
  { w: 24, h: 14, paint(g) {                                        // mammoth tusk
    for (let i = 0; i <= 40; i++) { const a = 0.25 + i * 0.066, s = 1 + Math.floor(i / 13); rect(g, i < 30 ? lit : dim, Math.round(12 - 10 * Math.cos(a)), Math.round(1 + 10 * Math.sin(a)), s, s); }
  } },
  { w: 14, h: 16, paint(g) {                                        // air bubbles
    for (const [x, y, s] of [[3, 11, 4], [8, 6, 3], [4, 2, 2], [11, 13, 2], [11, 1, 1]]) { rect(g, dim, x, y, s, s); rect(g, lit, x, y, Math.max(1, s - 2), Math.max(1, s - 2)); }
  } },
  { w: 17, h: 13, paint(g) {                                        // ice crystals
    for (const [x, h] of [[2, 6], [6, 11], [11, 8]]) for (let r = 0; r < h; r++) { const w = r < 2 ? 2 : 4; rect(g, dim, x + (4 - w >> 1), 13 - h + r, w, 1); rect(g, lit, x + 1, 13 - h + r); }
  } },
  { w: 26, h: 12, paint(g) {                                        // lost ski pole
    for (let i = 0; i < 24; i++) rect(g, dim, i, 10 - Math.round(i * 0.35), 2, 1);
    rect(g, dim, 2, 7, 1, 5); rect(g, dim, 0, 9, 5, 1); rect(g, lit, 21, 1, 4, 2);
  } },
];

export const snow = {
  layers: [
    { period: 640, top: 20, factor: 0.08, paint: paintFar },
    { period: 768, top: 66, factor: 0.22, head: 30, paint: paintMid, live: liveMid },
    { period: 640, top: 105, factor: 0.5, head: 14, paint: paintNear },
  ],
  clouds: { kind: 'puffy', count: 5 },
  sky, fore,
  buried: { snow: finds('#a0b8d4', '#d4e6f6'), ice: finds('#56a0d0', '#98d4f4') },
};
