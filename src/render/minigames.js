// Scenery that belongs to the mini-games: long-jump distance markers, fuel cans, bowling pins and the lava wave.

import { groundAt } from '../game/terrain.js';
import { drawText } from './fx.js';
import { LIP_X, MARKER_EVERY } from '../minigames/longjump.js';
import { PIN } from '../minigames/bowling.js';
import { interpolated } from './objects.js';
import { makeCanvas } from './sprites.js';
import { hash } from './hash.js';

const MARKERS = 50; // how many markers are drawn after the lip

function drawMarkers(ctx, mini, view) {
  for (let k = 0; k <= MARKERS; k++) {
    const x = view.sx(LIP_X + k * MARKER_EVERY);
    if (x < -20 || x > view.W + 20) continue;
    const gy = view.sy(groundAt(mini.run.terrain, LIP_X + k * MARKER_EVERY).y);
    const label = String(k * MARKER_EVERY);
    ctx.fillStyle = k ? '#fff' : '#ffd21f';
    ctx.fillRect(x, gy - 12, 1, 12);
    ctx.fillRect(x, gy - 12, 5, 3);
    drawText(ctx, label, x - Math.floor((label.length * 4 - 1) / 2), gy - 20, k ? '#fff' : '#ffd21f');
  }
  if (mini.touchX !== null) {
    const x = view.sx(mini.touchX), gy = view.sy(groundAt(mini.run.terrain, mini.touchX).y);
    ctx.fillStyle = '#ff4a3d';
    ctx.fillRect(x, gy - 6, 1, 6);
    ctx.fillRect(x - 2, gy - 6, 4, 2);
  }
}

// A red jerrycan, 8 × 10 px, bobbing a little.
function drawCan(ctx, view, can, t) {
  const x = view.sx(can.x) - 4, y = view.sy(can.y) - 5 + Math.round(Math.sin(t * 3 + can.x));
  ctx.fillStyle = '#000'; ctx.fillRect(x - 1, y - 1, 10, 12);
  ctx.fillStyle = '#d02a20'; ctx.fillRect(x, y + 2, 8, 8);
  ctx.fillStyle = '#ff7a6a'; ctx.fillRect(x + 1, y + 3, 1, 5);
  ctx.fillStyle = '#7a1410'; ctx.fillRect(x + 6, y + 3, 2, 7);
  ctx.fillStyle = '#ffd21f'; ctx.fillRect(x + 1, y, 3, 2); // spout
  ctx.fillStyle = '#fff'; ctx.fillRect(x + 3, y + 5, 2, 2);
}

// A skittle as big as its box: white, two red rings, a round head.
let pin = null;
function pinSprite() {
  if (pin) return pin;
  const w = Math.round(PIN.w * 16), h = Math.round(PIN.h * 16), rows = [0.4, 0.55, 0.6, 0.55, 0.4, 0.35, 0.45, 0.65, 0.85, 1, 1, 1, 1, 0.95, 0.85, 0.75];
  pin = makeCanvas(w, h);
  const g = pin.getContext('2d');
  for (let y = 0; y < h; y++) {
    const half = Math.max(2, Math.round(rows[Math.floor(y / h * rows.length)] * w / 2)), x = Math.round(w / 2) - half, red = y === 6 || y === 8;
    g.fillStyle = '#2a2630'; g.fillRect(x, y, 2 * half, 1);
    if (y > 0 && y < h - 1) { g.fillStyle = red ? '#e03a30' : '#f4f2ea'; g.fillRect(x + 1, y, 2 * half - 2, 1); g.fillStyle = red ? '#a02018' : '#c4c0b4'; g.fillRect(x + 2 * half - 3, y, 2, 1); }
  }
  return pin;
}

function drawPins(ctx, mini, view, alpha) {
  const img = pinSprite();
  for (const { body } of mini.pins) {
    const p = interpolated(body, alpha), x = view.sx(p.x);
    if (x < -30 || x > view.W + 30) continue;
    ctx.save();
    ctx.translate(x, view.sy(p.y));
    ctx.rotate(-p.angle);
    ctx.drawImage(img, -(img.width >> 1), -(img.height >> 1));
    ctx.restore();
  }
}

// The lava behind the car: everything left of its front, with a curling crest, bubbles and sparks.
const FRONT = ['#fff0a0', '#ffc030', '#ff7a20', '#e8501c'];
function drawWave(ctx, mini, view, t) {
  const { W, H } = view, front = view.sx(mini.wave);
  if (front < -30) {                                                         // off the screen: a glow says how near it is
    const near = 1 - Math.min(1, mini.gap / 60);
    for (let k = 0; k < 6; k++) { ctx.globalAlpha = near * 0.13 * (0.8 + 0.2 * Math.sin(t * 9)); ctx.fillStyle = '#ff5a1c'; ctx.fillRect(0, 0, (6 - k) * 5, H); }
    ctx.globalAlpha = 1;
    return;
  }
  for (let y = 0; y < H; y++) {
    const edge = Math.min(W, Math.round(front + 9 * Math.sin(y * 0.045 + t * 3) + 4 * Math.sin(y * 0.17 - t * 7) - 14 * Math.max(0, 1 - y / 50)));
    if (edge <= 0) continue;
    ctx.fillStyle = '#c43a10'; ctx.fillRect(0, y, edge, 1);
    FRONT.forEach((color, k) => { const w = [2, 3, 5, 9][k], from = edge - [2, 5, 10, 19][k]; ctx.fillStyle = color; ctx.fillRect(from, y, w, 1); });
  }
  for (let i = 0; i < 40; i++) {                                              // bubbles in it, sparks ahead of it
    const x = front - 12 - hash(i) * 180, y = (hash(i + 50) * H - t * (12 + 20 * hash(i + 99))) % H, s = 2 + (i % 3);
    if (x > 0) { ctx.fillStyle = i % 2 ? '#ff8a28' : '#8a2408'; ctx.fillRect(Math.round(x), Math.round((y + H) % H), s, s); }
    if (i < 12) { ctx.fillStyle = '#ffd860'; ctx.fillRect(Math.round(front + 4 + ((hash(i + 7) * 40 + t * 30) % 40)), Math.round((hash(i + 31) * H - t * 40 % H + H) % H), 1, 1); }
  }
}

// In front of the car.
export function drawMiniFront(ctx, mini, view, t) {
  if (mini.kind === 'lava') drawWave(ctx, mini, view, t);
}

export function drawMiniWorld(ctx, mini, view, t, alpha) {
  if (mini.kind === 'bowling') drawPins(ctx, mini, view, alpha);
  if (mini.kind === 'longjump') drawMarkers(ctx, mini, view);
  if (mini.kind === 'coinrush') {
    for (const can of mini.cans) {
      const x = view.sx(can.x);
      if (!can.got && x > -10 && x < view.W + 10) drawCan(ctx, view, can, t);
    }
  }
}
