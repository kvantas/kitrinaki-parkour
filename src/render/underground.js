// Decoration tied to the solid earth: things buried in it and dark silhouettes passing in front
// of it. Both only ever cover earth, never the track, the car or a coin.

import { makeCanvas } from './sprites.js';
import { hash } from './hash.js';

const PX = 16;
const sprites = new WeakMap();   // item definition → canvas (every item belongs to one world)
function spriteOf(item, colors) {
  let cv = sprites.get(item);
  if (!cv) { cv = makeCanvas(item.w, item.h); item.paint(cv.getContext('2d'), colors); sprites.set(item, cv); }
  return cv;
}

// ── buried things ─────────────────────────────────────────
const SAMPLE = 0.25;                       // m between ground samples
const CELL = 76;                           // px: at most one thing per cell and depth row
const ROWS = [[14, 12], [48, 12], [82, 14], [118, 16]];   // px under the surface: from, random extra
const CHANCE = 0.5;

// Ground height (m) and surface every SAMPLE m; undefined over pits.
function sampleGround(terrain) {
  const out = [];
  for (const line of terrain.polylines) {
    if (line.kind !== 'ground') continue;
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1];
      if (b.x <= a.x) continue;
      for (let k = Math.ceil((a.x - terrain.left) / SAMPLE); terrain.left + k * SAMPLE <= b.x; k++) {
        const y = a.y + (b.y - a.y) * (terrain.left + k * SAMPLE - a.x) / (b.x - a.x);
        if (!out[k] || y > out[k].y) out[k] = { y, s: b.s };
      }
    }
  }
  return out;
}

// Where everything lies in one level: [{ item, x, y }] in world px (y down), from left to right.
// `sets`: surface name → items. An item only goes where its whole width is under one surface.
export function placeBuried(terrain, sets) {
  const ground = sampleGround(terrain), out = [], x0 = Math.round(terrain.left * PX);
  const cells = Math.floor((terrain.right - terrain.left) * PX / CELL);
  for (let c = 0; c < cells; c++) ROWS.forEach(([from, extra], r) => {
    const s = c * 41 + r * 7 + 11, first = ground[Math.round(c * CELL / PX / SAMPLE)];
    const items = first && sets[first.s];
    if (!items || hash(s) > CHANCE) return;
    const item = items[Math.floor(hash(s + 1) * items.length)];
    if (item.near && r > 0) return;
    const x = c * CELL + Math.floor(hash(s + 2) * (CELL - item.w - 4)) + 2;
    let low = Infinity;
    for (let k = Math.floor((x - 5) / PX / SAMPLE); k <= Math.ceil((x + item.w + 5) / PX / SAMPLE); k++) {
      if (ground[k]?.s !== first.s) return;
      low = Math.min(low, ground[k].y);
    }
    out.push({ item, x: x0 + x, y: Math.round(-low * PX) + (item.near ? 4 : from + Math.floor(hash(s + 3) * extra)) });
  });
  return out;
}

const placed = new WeakMap();    // terrain → its buried things
export function drawBuried(ctx, terrain, sets, pal, view) {
  let list = placed.get(terrain);
  if (!list) placed.set(terrain, list = placeBuried(terrain, sets));
  const left = view.camPxX - view.W / 2, top = -view.camPxY - view.H / 2;
  for (const { item, x, y } of list) {
    if (x > left + view.W) break;
    if (x + item.w < left || y > top + view.H) continue;
    ctx.drawImage(spriteOf(item, pal.ground), x - left, y - top);
  }
}

// ── foreground silhouettes ────────────────────────────────
const FORE_SPEED = 1.5, FORE_CELL = 250, FORE_CHANCE = 0.7;
const MARGIN = 6;                // px of earth left visible above a silhouette
const EASE = 26;                 // px beside it over which it sinks before a pit or a lower stretch

// Screen y for a w × h silhouette at x: standing on the bottom edge, or lower where it would not
// stay inside the earth. `tops`: the ground's top in every screen column (Infinity over pits).
export function foreTop(tops, x, { w, h }, H) {
  let y = H - h;
  for (let c = Math.max(0, x - EASE); c < Math.min(tops.length, x + w + EASE); c++) {
    const away = Math.max(0, x - c, c - x - w + 1);
    y = Math.max(y, Math.min(H, tops[c]) + MARGIN - (away / EASE) * 40);
  }
  return Math.round(y);
}

export function drawForeground(ctx, items, tops, view) {
  const scroll = Math.round(view.camPxX * FORE_SPEED);
  for (let i = Math.floor((scroll - 80) / FORE_CELL); i * FORE_CELL < scroll + view.W; i++) {
    if (hash(i + 5000) > FORE_CHANCE) continue;
    const item = items[Math.floor(hash(i + 5100) * items.length)];
    const x = i * FORE_CELL + Math.floor(hash(i + 5200) * 120) - scroll;
    if (x > view.W || x + item.w < 0) continue;
    const y = foreTop(tops, x, item, view.H);
    if (y < view.H) ctx.drawImage(spriteOf(item), x, y);
  }
}
