// Pixel-art drawing helpers shared by the sky, the scenery layers and the scenes.

import { makeCanvas } from './sprites.js';
import { hash } from './hash.js';

export const BASE_W = 384, MAX_W = 560, H = 216;   // game canvas: 16:9, or wider on a wider screen (layout.js viewWidth)
export let W = BASE_W;                              // width of the picture being drawn
export const setWidth = w => { W = w; };
export const sunSide = pal => ((pal.sun?.x ?? 0) < BASE_W / 2 ? -1 : 1);   // where the light comes from
export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const mod = (a, n) => ((a % n) + n) % n;
export const clamp01 = v => Math.max(0, Math.min(1, v));

// 4×4 ordered-dither thresholds in (0, 1): a pixel takes the next colour when its mix > threshold.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
export const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

// '#rrggbb' or 'rgb(r,g,b)' → [r, g, b]
export function hexRgb(color) {
  if (color[0] !== '#') return color.match(/\d+/g).map(Number);
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const mixRgb = (a, b, t) => a.map((v, k) => Math.round(lerp(v, b[k], t)));
export const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
export const mixHex = (a, b, t) => css(mixRgb(hexRgb(a), hexRgb(b), t));

// Smooth 2-D value noise in [0, 1) on a grid of `cell` px.
export function noise(x, y, cell, seed) {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell), fx = x / cell - gx, fy = y / cell - gy;
  const h = (i, j) => hash((gx + i) * 7919 + (gy + j) * 104729 + seed);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h(0, 0), h(1, 0), sx), lerp(h(0, 1), h(1, 1), sx), sy);
}

// Canvas filled by a function (x, y) → [r, g, b] or null (transparent). Written straight into
// ImageData, which is much faster than one fillRect per pixel.
export function pixelCanvas(w, h, fn) {
  const cv = makeCanvas(w, h), g = cv.getContext('2d'), img = new ImageData(w, h), d = img.data;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const c = fn(x, y);
    if (c) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; }
  }
  g.putImageData(img, 0, 0);
  return cv;
}

export const rect = (g, color, x, y, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x, y, w, h); };

export function disc(g, cx, cy, r, color) {
  g.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const hw = Math.floor(Math.sqrt(r * r - dy * dy + 0.5));
    g.fillRect(cx - hw, cy + dy, 2 * hw + 1, 1);
  }
}

// Lumpy lit shape (tree crown, bush, cloud): discs [x, y, r] painted as one body. `tones` go from
// dark to light and are dithered into each other; `sunDir` is the side the light comes from.
export function blob(g, discs, tones, sunDir) {
  const x0 = Math.min(...discs.map(d => d[0] - d[2])), x1 = Math.max(...discs.map(d => d[0] + d[2]));
  const y0 = Math.min(...discs.map(d => d[1] - d[2])), y1 = Math.max(...discs.map(d => d[1] + d[2]));
  for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) {
    let light = null;
    for (const [cx, cy, r] of discs) {
      const nx = (x - cx) / r, ny = (y - cy) / r;
      if (nx * nx + ny * ny <= 1.05) light = nx * sunDir * 0.45 - ny * 0.75;   // the last disc is in front
    }
    if (light === null) continue;
    const level = Math.floor((light + 0.85) / 1.7 * tones.length + (bayer(x, y) - 0.5) * 0.7);
    rect(g, tones[Math.max(0, Math.min(tones.length - 1, level))], x, y);
  }
}

// Glow around a light: three flat translucent steps with dithered edges.
export function glow(g, cx, cy, r, color, strength = 0.13) {
  g.globalAlpha = strength;
  for (const size of [r, r * 0.65, r * 0.35]) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (Math.hypot(x, y) + bayer(cx + x, cy + y) * 3 < size) rect(g, color, cx + x, cy + y);
  }
  g.globalAlpha = 1;
}
