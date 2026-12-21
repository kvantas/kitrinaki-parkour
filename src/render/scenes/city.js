// World 4, Πόλη: a hazy skyline at dusk, lit blocks with a crane and an elevated train, a wet street.
// See parallax.js for what a scene is made of.

import { W, bayer, blob, clamp01, css, glow, hexRgb, mixHex, mixRgb, mod, noise, rect } from '../pixels.js';
import { hash } from '../hash.js';

const LAMP = '#ffe2a0', WINDOWS = ['#ffd878', '#ffe8b0', '#f8a850', '#bfe0f0'];

// Tower fronts from left to right without big overlaps: { x, w, h, seed }.
function row(P, seed, [wMin, wVar], [hMin, hVar], gap) {
  const out = [];
  for (let x = 0, i = 0; ; i++) {
    const s = seed + i * 11, w = wMin + 2 * Math.floor(hash(s) * wVar / 2);
    if (x + w > P) return out;
    out.push({ x, w, h: hMin + Math.floor(Math.pow(hash(s + 1), 1.6) * hVar), seed: s });
    x += w + Math.floor(hash(s + 2) * gap);
  }
}

// ── far: two rows of skyscrapers fading into the haze ─────
const FAR_BASE = 96;
function paintFar(k) {
  const { g, P, h, pal, sunDir } = k, sky = pal.sky[1], fill = pal.far.fill;
  const skyline = (towers, color) => {
    const lit = mixHex(color, sky, 0.3), dark = mixHex(color, '#28304c', 0.2), dots = mixHex(color, '#ffe0a0', 0.4);
    for (const { x, w, h: th, seed } of towers) {
      const y = FAR_BASE - th, style = Math.floor(hash(seed + 3) * 5);
      rect(g, color, x, y, w, th);
      rect(g, dark, sunDir > 0 ? x : x + w - 3, y, 3, th); rect(g, lit, sunDir > 0 ? x + w - 1 : x, y, 1, th); rect(g, lit, x, y, w, 1);
      const mid = x + (w >> 1);
      if (style === 0) { rect(g, color, x + 3, y - 6, w - 6, 6); rect(g, lit, x + 3, y - 6, w - 6, 1); rect(g, color, mid - 2, y - 11, 4, 5); }
      else if (style === 1) { rect(g, color, mid, y - 14, 1, 14); rect(g, color, mid - 2, y - 3, 5, 3); }
      else if (style === 2) for (let i = 0; i < w >> 1; i++) rect(g, color, x + i, y - (i >> 1), w - 2 * i, 1);
      else if (style === 3) for (let i = 0; i < w; i++) rect(g, color, x + i, y - (i >> 1), 1, (i >> 1) + 1);
      for (let wy = y + 4; wy < FAR_BASE; wy += 4) for (let wx = x + 4; wx < x + w - 4; wx += 3) if (hash(wx * 53 + wy * 7 + seed) > 0.8) rect(g, dots, wx, wy);
    }
  };
  skyline(row(P, 100, [18, 16], [44, 42], 8), css(mixRgb(hexRgb(fill), hexRgb(sky), 0.62)));
  skyline(row(P, 300, [16, 18], [22, 38], 14), css(mixRgb(hexRgb(fill), hexRgb(sky), 0.32)));
  rect(g, fill, 0, FAR_BASE, P, h);
  g.globalCompositeOperation = 'source-atop';                       // haze over the towers only, thicker towards the street
  g.fillStyle = sky;
  for (let y = 30; y < h; y++) for (let x = 0; x < P; x++) if (bayer(x, y) < clamp01((y - 30) / 90) * 0.6) g.fillRect(x, y, 1, 1);
  g.globalCompositeOperation = 'source-over';
}

// ── middle: blocks with lit windows, crane, train line ────
const BASE = 76, DECK = 53, CRANE = 330;
const BRICK = ['#5c4a5c', '#465474', '#54506c', '#3e4c68', '#6a5460'];

function paintMid(k) {
  const { g, P, h, pal, sunDir } = k;
  rect(g, pal.mid.fill, 0, 40, P, h);
  k.blink = [];
  for (const b of row(P, 500, [26, 18], [34, 44], 12)) {
    if (b.x < CRANE + 26 && b.x + b.w > CRANE - 26) { site(g, b, sunDir); continue; }
    block(g, b, k, sunDir);
  }
  // Tower crane mast.
  for (let y = -26; y < BASE; y++) { rect(g, '#a88a40', CRANE - 2, y); rect(g, '#7c6838', CRANE + 2, y); rect(g, '#8c7438', CRANE - 2 + mod(y, 8) % 5, y); }
  // Viaduct in front of the blocks.
  for (let x = 20; x < P; x += 96) { rect(g, '#2c3450', x, DECK + 5, 9, h); rect(g, '#465070', sunDir > 0 ? x + 7 : x, DECK + 5, 2, h); rect(g, '#2c3450', x - 4, DECK + 5, 17, 3); }
  rect(g, '#586488', 0, DECK - 1, P, 1); rect(g, '#3a4464', 0, DECK, P, 4); rect(g, '#262e48', 0, DECK + 4, P, 1);
  for (let x = 0; x < P; x += 8) rect(g, '#4c5878', x, DECK - 4, 1, 3);
  rect(g, '#4c5878', 0, DECK - 5, P, 1);
}

function block(g, { x, w, h, seed }, k, sunDir) {
  const y = BASE - h, face = BRICK[Math.floor(hash(seed + 4) * BRICK.length)], style = Math.floor(hash(seed + 5) * 4);
  const dark = mixHex(face, '#141830', 0.35), lit = mixHex(face, '#ffc8a0', 0.3), glass = mixHex(face, '#8ca8d0', 0.22);
  rect(g, face, x, y, w, h); rect(g, dark, sunDir > 0 ? x : x + w - 4, y, 4, h); rect(g, lit, sunDir > 0 ? x + w - 1 : x, y, 1, h);
  rect(g, lit, x - 1, y - 1, w + 2, 1); rect(g, dark, x - 1, y, w + 2, 1);
  const x0 = x + (sunDir > 0 ? 6 : 3), x1 = x + w - (sunDir > 0 ? 3 : 6), [sx, sy, ww, wh] = [[5, 7, 3, 4], [4, 6, 2, 3], [7, 7, 5, 3], [5, 8, 3, 5]][style];
  for (let wy = y + 4; wy < BASE - 6; wy += sy) for (let wx = x0; wx + ww <= x1; wx += sx) {
    const r = hash(wx * 31 + wy * 101 + seed), on = r > 0.6;
    const color = on ? WINDOWS[Math.floor(hash(wx + wy * 17 + seed) * WINDOWS.length)] : glass;
    rect(g, color, wx, wy, ww, wh);
    if (on) rect(g, mixHex(face, '#ffb860', 0.45), wx, wy + wh, ww, 1);   // light on the sill
    if (style === 3) rect(g, dark, wx - 1, wy + wh, ww + 2, 1);           // balconies
    if (r > 0.92) k.blink.push({ x: wx, y: wy, w: ww, h: wh, off: glass, s: wx * 7 + wy });
  }
  const top = Math.floor(hash(seed + 6) * 4), mid = x + (w >> 1);
  if (top === 0) {                                                  // water tank
    rect(g, dark, mid - 4, y - 5, 1, 4); rect(g, dark, mid + 4, y - 5, 1, 4); rect(g, '#6c5450', mid - 5, y - 12, 11, 7); rect(g, '#8a6c60', mid + (sunDir > 0 ? 2 : -5), y - 12, 4, 7);
    for (let i = 0; i < 3; i++) rect(g, '#4a3c44', mid - 4 + i, y - 13 - i, 9 - 2 * i, 1);
  } else if (top === 1) { rect(g, dark, x + 4, y - 4, 8, 3); rect(g, face, x + w - 10, y - 6, 6, 5); rect(g, lit, x + w - 10, y - 6, 6, 1); }
  else if (top === 2) { rect(g, dark, mid, y - 15, 1, 14); rect(g, dark, mid - 3, y - 9, 7, 1); rect(g, dark, mid - 2, y - 12, 5, 1); k.blink.push({ x: mid, y: y - 16, w: 1, h: 1, lamp: true, s: x }); }
  else if (w > 30) {                                                // billboard
    rect(g, dark, x + 6, y - 4, 1, 3); rect(g, dark, x + w - 8, y - 4, 1, 3); rect(g, '#20263c', x + 3, y - 14, w - 7, 10); rect(g, '#3c8c94', x + 4, y - 13, w - 9, 8);
    rect(g, '#f4d070', x + 7, y - 11, 8, 4); rect(g, '#f8f0e0', x + 18, y - 11, w - 26, 1); rect(g, '#f8f0e0', x + 18, y - 8, w - 29, 1);
  }
}

// Building under construction: bare floors and columns.
function site(g, { x, w, h }, sunDir) {
  const y = BASE - Math.min(h, 40);
  for (let fy = y; fy < BASE; fy += 9) { rect(g, '#6c7088', x, fy, w, 2); rect(g, '#484e68', x, fy + 2, w, 1); }
  for (let cx = x + 1; cx < x + w; cx += 8) { rect(g, '#585e78', cx, y - 4, 2, BASE - y + 4); rect(g, '#7c809a', cx + (sunDir > 0 ? 1 : 0), y - 4, 1, BASE - y + 4); }
}

const TRAIN_EVERY = 17, TRAIN_LEN = 156;
function liveMid(ctx, k, x0, y0, t) {
  for (const b of k.blink) {                                        // lights going on and off
    const x = x0 + b.x;
    if (x < -6 || x > W) continue;
    if (b.lamp) { if ((t + b.s * 0.13) % 2 < 1) { rect(ctx, '#ff5a50', x, y0 + b.y); ctx.globalAlpha = 0.35; rect(ctx, '#ff5a50', x - 1, y0 + b.y - 1, 3, 3); ctx.globalAlpha = 1; } }
    else if (hash(b.s + Math.floor(t / 5 + hash(b.s) * 5)) > 0.55) rect(ctx, b.off, x, y0 + b.y, b.w, b.h);
  }
  // Crane jib: seen from the side, its turning shows as a change of length.
  const cx = x0 + CRANE, cy = y0 - 26;
  if (cx > -80 && cx < W + 80) {
    const c = Math.cos(t * 0.09), len = Math.round(58 * c), tail = Math.round(-20 * c), dir = Math.sign(len) || 1;
    for (let i = 0; i <= Math.abs(len); i++) { rect(ctx, '#c0a048', cx + i * dir, cy); if (i % 4 < 2) rect(ctx, '#8c7438', cx + i * dir, cy - 2 + (i % 2)); }
    for (let i = 0; i <= Math.abs(tail); i++) rect(ctx, '#c0a048', cx - i * dir, cy);
    rect(ctx, '#4c526c', cx + tail - 2, cy, 5, 4); rect(ctx, '#a88a40', cx - 1, cy - 7, 3, 8); rect(ctx, '#d8e4f0', cx + dir * 2 - 1, cy + 2, 3, 3);
    const hx = cx + Math.round(len * 0.72), drop = 16 + Math.round(6 * Math.sin(t * 0.21));
    rect(ctx, '#2c3450', hx, cy + 1, 1, drop); rect(ctx, '#8a5a50', hx - 4, cy + drop, 9, 3);
  }
  const lap = t % TRAIN_EVERY, tx = Math.round(W + 20 - lap * 105), ty = y0 + DECK - 14;
  if (tx < -TRAIN_LEN) return;
  for (let c = 0; c < 3; c++) {
    const x = tx + c * 52;
    rect(ctx, '#7c8cac', x, ty, 50, 1); rect(ctx, '#a83c48', x, ty + 1, 50, 11); rect(ctx, '#d8dce8', x, ty + 8, 50, 1); rect(ctx, '#6c2838', x, ty + 11, 50, 1); rect(ctx, '#20263c', x + 6, ty + 12, 10, 1); rect(ctx, '#20263c', x + 34, ty + 12, 10, 1);
    for (let i = 0; i < 5; i++) rect(ctx, i === 2 ? '#c89ca0' : '#ffe8b0', x + 4 + i * 9, ty + 3, 6, i === 2 ? 8 : 4);
    if (c < 2) rect(ctx, '#20263c', x + 50, ty + 5, 2, 5);
  }
  rect(ctx, '#fff8d8', tx - 1, ty + 8, 2, 2);
}

// ── near: the street, level, with barriers and lamps ──────
const STREET = 27;
function paintNear(k) {
  const { g, P, pal, sunDir } = k, fill = hexRgb(pal.near.fill), top = hexRgb(pal.near.top), deep = [14, 18, 34];
  k.pixels((x, y) => {
    const dy = y - STREET;
    if (dy < 0) return null;
    if (dy < 2) return top;
    // Concrete wall below the pavement (seen in pits): panels, stains, darker downwards.
    let c = fill;
    if (dy === 2 || dy % 28 === 27 || x % 40 === 39) c = mixRgb(fill, deep, 0.35);
    else if (dy % 28 === 0 || x % 40 === 0) c = mixRgb(fill, top, 0.35);
    else if (noise(x, y * 0.35, 7, 31) > 0.72) c = mixRgb(fill, deep, 0.14);
    const depth = clamp01((dy - 22) / 80) * 3, step = Math.floor(depth) + (depth % 1 > bayer(x, y) ? 1 : 0);
    return step ? mixRgb(c, deep, step * 0.24) : c;
  });
  for (const x of [70, 230, 390, 550]) {                            // street lamps
    glow(g, x + 9, STREET - 33, 17, LAMP);
    rect(g, '#262c44', x, STREET - 36, 2, 36); rect(g, '#46506c', x + (sunDir > 0 ? 1 : 0), STREET - 34, 1, 34); rect(g, '#262c44', x - 1, STREET - 4, 4, 4);
    g.globalAlpha = 0.1; g.fillStyle = LAMP;                        // cone of light on the street
    for (let y = -33; y < 0; y++) g.fillRect(x + 6 - ((y + 33) >> 2), STREET + y, 6 + ((y + 33) >> 1), 1);
    g.globalAlpha = 1;
    rect(g, '#262c44', x, STREET - 37, 11, 1); rect(g, '#262c44', x + 6, STREET - 36, 6, 1); rect(g, '#fff6d8', x + 7, STREET - 35, 4, 1);
  }
  const plank = (x, w) => {                                         // level road-works barrier
    rect(g, '#30364c', x + 3, STREET - 10, 2, 10); rect(g, '#30364c', x + w - 5, STREET - 10, 2, 10);
    for (const y of [STREET - 11, STREET - 6]) for (let i = 0; i < w; i++) for (let r = 0; r < 3; r++) rect(g, mod(i + r, 10) < 5 ? '#8c4c50' : '#8c90a0', x + i, y + r);
  };
  for (const [x, n] of [[96, 3], [420, 4]]) for (let i = 0; i < n; i++) plank(x + i * 32, 28);
  for (const x of [84, 200, 206, 412, 556]) {                       // cones
    for (let r = 0; r < 7; r++) rect(g, r === 3 || r === 4 ? '#e8e0d8' : '#c8643c', x - (r >> 1), STREET - 7 + r, 1 + 2 * (r >> 1), 1);
    rect(g, '#8c4430', x - 4, STREET - 1, 9, 1);
  }
  const s = 268;                                                    // bus stop with a lit poster
  rect(g, '#262c44', s, STREET - 25, 46, 2); rect(g, '#46506c', s, STREET - 26, 46, 1); rect(g, '#262c44', s + 2, STREET - 23, 2, 23); rect(g, '#262c44', s + 42, STREET - 23, 2, 23);
  rect(g, mixHex(pal.near.fill, '#8cb0d0', 0.3), s + 4, STREET - 21, 24, 17); rect(g, mixHex(pal.near.fill, '#c0dcf0', 0.45), s + 7, STREET - 20, 2, 14);
  rect(g, '#f0e8d0', s + 30, STREET - 21, 11, 17); rect(g, '#4c9ca4', s + 31, STREET - 20, 9, 9); rect(g, '#e0a040', s + 33, STREET - 17, 5, 4); rect(g, '#8c8478', s + 32, STREET - 9, 7, 1); rect(g, '#8c8478', s + 32, STREET - 7, 5, 1);
  rect(g, '#6c5450', s + 6, STREET - 7, 20, 2);
  for (const [x, r] of [[24, 6], [40, 5], [336, 6], [350, 5], [620, 5]]) {   // planters
    blob(g, [[x - r, STREET - 7, r * 0.8], [x + r, STREET - 7, r * 0.8], [x, STREET - 9, r]], ['#1c3440', '#28484a', '#3c6454'], sunDir);
    rect(g, '#5c6480', x - r - 3, STREET - 4, 2 * r + 7, 4); rect(g, '#8088a4', x - r - 3, STREET - 4, 2 * r + 7, 1);
  }
}

// ── sky life: an airliner with blinking lights ────────────
function sky(ctx, t) {
  const lap = Math.floor(t / 31), p = t - lap * 31, x = Math.round(p * 22 - 20), y = Math.round(20 + hash(lap + 3) * 20 - p * 0.3);
  if (x > W + 10) return;
  rect(ctx, '#d8dce8', x - 5, y, 11, 1); rect(ctx, '#aab4cc', x - 6, y - 2, 2, 2); rect(ctx, '#aab4cc', x - 1, y + 1, 3, 1);
  if (t % 1 < 0.15) rect(ctx, '#ffffff', x, y + 1);
  if (t % 1.4 < 0.5) rect(ctx, '#ff5a50', x - 6, y - 3);
}

// ── foreground silhouettes ────────────────────────────────
const DARK = '#141a2c', DARK2 = '#242c44';
const fore = [
  { w: 60, h: 20, paint(g) {                                        // railing
    rect(g, DARK, 0, 2, 60, 2); rect(g, DARK2, 0, 2, 60, 1); rect(g, DARK, 0, 14, 60, 1);
    for (let x = 2; x < 60; x += 6) rect(g, DARK, x, 3, x % 18 === 2 ? 2 : 1, 17);
  } },
  { w: 20, h: 20, paint(g) { for (let r = 0; r < 17; r++) rect(g, r > 5 && r < 10 ? DARK2 : DARK, 10 - (r >> 1) + 1, 1 + r, Math.max(2, 2 * (r >> 1) - 1), 1); rect(g, DARK, 0, 17, 20, 3); } },
  { w: 16, h: 21, paint(g) {                                        // hydrant
    rect(g, DARK, 4, 3, 8, 18); rect(g, DARK, 5, 1, 6, 2); rect(g, DARK, 7, 0, 2, 1); rect(g, DARK, 1, 8, 14, 4); rect(g, DARK, 2, 18, 12, 3); rect(g, DARK2, 10, 3, 1, 15); rect(g, DARK2, 4, 5, 8, 1);
  } },
];

// ── things buried under the road ──────────────────────────
const buried = { asphalt: [
  { w: 58, h: 9, paint(g) {                                         // pipe with flanges
    rect(g, '#3c4454', 0, 2, 58, 6); rect(g, '#566074', 0, 3, 58, 2); rect(g, '#2a2e3a', 0, 7, 58, 1);
    for (const x of [0, 27, 55]) { rect(g, '#4a5264', x, 1, 3, 8); rect(g, '#687288', x, 1, 3, 1); }
  } },
  { w: 40, h: 22, paint(g) {                                        // pipe turning down
    rect(g, '#5c4640', 0, 2, 34, 5); rect(g, '#7a5c50', 0, 3, 34, 1); rect(g, '#5c4640', 30, 2, 5, 20); rect(g, '#7a5c50', 33, 5, 1, 17); rect(g, '#6c5248', 28, 1, 8, 7); rect(g, '#6c5248', 0, 1, 3, 7);
  } },
  { w: 44, h: 10, paint(g) { for (let x = 0; x < 44; x++) for (const [r, c] of [[0, '#5c5038'], [3, '#603c40'], [6, '#38505c']]) rect(g, c, x, Math.round(r + 1.5 + 1.5 * Math.sin(x * 0.14 + r * 0.2))); } },
  { w: 26, h: 14, paint(g) {                                        // old brickwork
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) if (hash(r * 9 + i + 40) > 0.25) { const x = i * 7 - (r % 2) * 3; rect(g, '#54424a', x, r * 3 + 1, 6, 2); rect(g, '#665058', x, r * 3 + 1, 6, 1); }
  } },
  { w: 18, h: 9, paint(g) { blob(g, [[5, 5, 3.6], [12, 5, 4]], ['#363a46', '#4c505e', '#5e6474'], -1); } },
] };

export const city = {
  layers: [
    { period: 640, top: 20, factor: 0.08, head: 16, paint: paintFar },
    { period: 768, top: 62, factor: 0.22, head: 40, paint: paintMid, live: liveMid },
    { period: 640, top: 105, factor: 0.5, head: 14, paint: paintNear },
  ],
  clouds: { kind: 'bank', count: 6 },
  sky, fore, buried,
};
