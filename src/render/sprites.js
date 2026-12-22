// Procedural pixel-art sprites, pre-rendered once to offscreen canvases. The cars: see carart.js.
// Pixel maps are arrays of strings; each character is a key into a colour map.

import { FRAME, paintBody, paintDriver, paintWheel } from './carart.js';
import { Turning } from './rotate.js';

export function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Draw rows of characters ('.' = transparent) with a char → colour map.
export function fromRows(rows, colors) {
  const cv = makeCanvas(rows[0].length, rows.length);
  const g = cv.getContext('2d');
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = colors[row[x]];
      if (!col) continue;
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }
  });
  return cv;
}

// Lighten (f > 0) or darken (f < 0) a #rrggbb colour.
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => {
    const v = (n >> s) & 255;
    return Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f));
  };
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

const PX = 16;
const WHEEL_FRAMES = 24;

// --- Coin: 6 spin frames ----------------------------------------------------
function buildCoinFrame(i) {
  const rx = [5, 4, 2.2, 1, 2.2, 4][i], cv = makeCanvas(12, 12), g = cv.getContext('2d');
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
    const dx = (x + 0.5 - 6) / (rx + 0.6), dy = (y + 0.5 - 6) / 5.6, d = Math.hypot(dx, dy);
    if (d > 1) continue;
    let col = '#ffd21f';
    if (d > 0.78) col = '#a86a00';
    else if (d < 0.5 && rx > 3 && dy > -0.25 && dy < 0.3 && dx > -0.3 && dx < 0.3) col = '#c88a10';
    else if (dx + dy < -0.7) col = '#fff08a';
    g.fillStyle = col;
    g.fillRect(x, y, 1, 1);
  }
  return cv;
}

// --- Flags: waving cloth, 3 frames × (white | green) -------------------------
function buildFlagCloth(color, frame) {
  const cv = makeCanvas(15, 12), g = cv.getContext('2d');
  for (let x = 0; x < 14; x++) {
    const off = Math.round(Math.sin(x * 0.7 - frame * 2.1) * 1.2 * (x / 13)) + 1;
    g.fillStyle = '#2a2630'; g.fillRect(x, off, 1, 9);
    g.fillStyle = color; g.fillRect(x, off + 1, 1, 7);
    g.fillStyle = x % 5 === 0 ? color : shade(color, -0.18); g.fillRect(x, off + 6, 1, 2);
  }
  g.fillStyle = '#2a2630'; g.fillRect(14, 3, 1, 7);
  return cv;
}

// --- Finish banner: 64×12 checkered strip ------------------------------------
function buildBanner() {
  const cv = makeCanvas(64, 12), g = cv.getContext('2d');
  g.fillStyle = '#111'; g.fillRect(0, 0, 64, 12);
  for (let i = 0; i < 15; i++) for (let j = 0; j < 2; j++) {
    g.fillStyle = (i + j) % 2 ? '#fff' : '#111';
    g.fillRect(2 + i * 4, 2 + j * 4 + 0, 4, 4);
  }
  g.fillStyle = '#fff'; g.fillRect(2, 10, 60, 1);
  return cv;
}

const cache = new Map();

// Sprites for a car spec (cached by car id): body, driver's heads, wheel frames, and the shared extras.
export function getSprites(spec) {
  if (cache.has(spec.id)) return cache.get(spec.id);
  const body = paintBody(spec), { driver } = body, R = spec.wheels[0].radius * PX + 0.2;
  const xs = spec.body.flat().map(p => p.x * PX);
  const faces = Object.fromEntries(['calm', 'happy', 'scared'].map(face => {
    const img = paintDriver(spec.id, driver.kind, face);
    return [face, new Turning(img, { x: Math.floor(img.width / 2), y: Math.floor(img.height / 2) })];
  }));
  const s = {
    car: new Turning(body.canvas, { x: FRAME.x, y: FRAME.y }), carWidth: Math.max(...xs) - Math.min(...xs), lights: { brake: body.brake, head: body.head },
    driver: { ...driver, faces },
    wheel: Array.from({ length: WHEEL_FRAMES }, (_, i) => paintWheel(spec.id, R, i / WHEEL_FRAMES * Math.PI * 2)),
    coin: Array.from({ length: 6 }, (_, i) => buildCoinFrame(i)),
    flag: {
      white: [0, 1, 2].map(f => buildFlagCloth('#f4f4f4', f)),
      green: [0, 1, 2].map(f => buildFlagCloth('#3ad04a', f)),
    },
    banner: buildBanner(),
  };
  cache.set(spec.id, s);
  return s;
}

// A point fixed to the car (px from its origin, y down) on the screen, for a car at (x, y) turned by `angle`.
export const onCar = (x, y, angle, px, py) => ({ x: x + px * Math.cos(angle) + py * Math.sin(angle), y: y - px * Math.sin(angle) + py * Math.cos(angle) });

// The body with the driver in it. mood: { face, lean, bob } (lean/bob: px forward / down).
export function drawBody(ctx, { car, driver }, x, y, angle = 0, mood = null) {
  car.draw(ctx, x, y, angle);
  const at = onCar(x, y, angle, driver.x + Math.round(mood?.lean ?? 0), driver.y + Math.round(mood?.bob ?? 0));
  driver.faces[mood?.face ?? 'calm'].draw(ctx, at.x, at.y, angle);
}

// Wheel frame for a body angle (CCW positive): clockwise rolling shows as forward motion.
export function wheelFrame(sprites, angle) {
  const t = ((angle / (Math.PI * 2)) % 1 + 1) % 1;
  return sprites.wheel[Math.round(t * WHEEL_FRAMES) % WHEEL_FRAMES];
}
