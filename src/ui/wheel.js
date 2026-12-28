// The lucky wheel screen: the wheel on a small canvas, the spins left, and the missions that win more of them.

import { SLICES, spinsLeft } from '../game/wheel.js';
import { missionList } from '../game/missions.js';
import { dateSeed } from '../minigames/daily.js';
import { drawLabel } from '../render/font.js';
import { t } from '../core/i18n.js';

const SIZE = 104, R = 47, SPIN_TIME = 3.4, TURNS = 5;   // px; s; whole turns before it stops
const COLORS = ['#e8503a', '#f2c230', '#3ab070', '#4a90e0', '#e8503a', '#f2c230', '#3ab070', '#9a5ad0'];
const SLICE = 2 * Math.PI / SLICES.length;

export function html(save, { spin, won }) {
  const left = spinsLeft(save, dateSeed());
  const label = spin ? '…' : left ? t`Γύρνα! (${left})` : t('Έλα πάλι αύριο!');
  const missions = missionList(save).map(m => `<div class="mission"><span>${m.text}</span><b>${Math.floor(m.have)}/${m.goal}</b><i class="pbar"><i style="width:${m.have / m.goal * 100}%"></i></i></div>`).join('');
  return `<div class="panel menu" id="wheel"><h2>${t('Τυχερός τροχός')}</h2><div class="wcols">
    <canvas id="wheelcv" width="${SIZE}" height="${SIZE}"></canvas>
    <div class="wright"><p class="won">${won ? t`Κέρδισες ${`<em>● ${won}</em>`}!` : '&nbsp;'}</p>
      <button type="button" class="wide" data-act="spin" data-arg="" data-hint=""${spin || !left ? ' disabled' : ''}>${label}</button>
      <h3>${t('Αποστολές')}</h3>${missions}<p class="note">${t('Κάθε αποστολή: ● 25 και ένας γύρος. Γύρους δίνουν και τα μετάλλια.')}</p></div></div>
    <div class="row"><button type="button" class="" data-act="title" data-arg="" data-hint=""${spin ? ' disabled' : ''}>${t('Πίσω')}</button></div></div>`;
}

// The wheel turned by `angle` (clockwise), pixel by pixel so it stays pixel art.
function draw(ctx, angle, lit) {
  const c = SIZE / 2, img = ctx.createImageData(SIZE, SIZE), put = (x, y, hex, k = 1) => {
    const n = parseInt(hex.slice(1), 16), o = (y * SIZE + x) * 4;
    img.data.set([(n >> 16) * k, (n >> 8 & 255) * k, (n & 255) * k, 255], o);
  };
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const dx = x + 0.5 - c, dy = y + 0.5 - c, r = Math.hypot(dx, dy);
    if (r > R + 3) continue;
    if (r > R) { put(x, y, Math.floor((Math.atan2(dy, dx) + Math.PI) / SLICE * 2) % 2 === lit ? '#fff0a0' : '#8a6a2a'); continue; }
    const a = (Math.atan2(dx, -dy) - angle + SLICE / 2 + 20 * Math.PI) % (2 * Math.PI), i = Math.floor(a / SLICE), edge = Math.min(a - i * SLICE, (i + 1) * SLICE - a) * r;
    put(x, y, r < 7 ? '#f6e27a' : COLORS[i], edge < 0.6 && r >= 7 ? 0.45 : r > R - 2 ? 0.75 : 1);
  }
  ctx.putImageData(img, 0, 0);
  SLICES.forEach((s, i) => {
    const a = angle + i * SLICE, x = c + Math.sin(a) * R * 0.68, y = c - Math.cos(a) * R * 0.68;
    drawLabel(ctx, String(s.coins), x, Math.round(y) - 3, { align: 0.5, color: s.coins >= 200 ? '#fff0a0' : '#ffffff' });
  });
  ctx.fillStyle = '#1a1423'; for (let k = 0; k < 9; k++) ctx.fillRect(c - 5 + (k >> 1), k, 11 - 2 * (k >> 1), 1);   // pointer
  ctx.fillStyle = '#ff4030'; for (let k = 0; k < 7; k++) ctx.fillRect(c - 3 + (k >> 1), k + 1, 7 - 2 * (k >> 1), 1);
}

// Draws the wheel at rest, or lets it run to the slice that was drawn: act('tick') at every slice, act('spinDone') at the end.
export function after(root, { spin, rest = 0 }, act) {
  const cv = root.querySelector('#wheelcv'), ctx = cv.getContext('2d');
  const target = i => -i * SLICE;   // the angle that brings slice i under the pointer
  if (!spin) return draw(ctx, target(rest), 0);
  const from = target(rest), to = target(spin.index) + 2 * Math.PI * (TURNS + 1), t0 = performance.now();
  let last = 0;
  const frame = now => {
    if (!cv.isConnected) return;   // the screen is gone; the coins are already paid
    const f = Math.min(1, (now - t0) / 1000 / SPIN_TIME), angle = from + (to - from) * (1 - (1 - f) ** 3), step = Math.floor(angle / SLICE + 0.5);
    draw(ctx, angle, Math.floor(now / 120) % 2);
    if (step !== last) { last = step; act('tick'); }
    if (f < 1) requestAnimationFrame(frame); else act('spinDone');
  };
  requestAnimationFrame(frame);
}
