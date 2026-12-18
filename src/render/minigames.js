// Scenery that belongs to the mini-games: long-jump distance markers and fuel cans.

import { groundAt } from '../game/terrain.js';
import { drawText } from './fx.js';
import { LIP_X, MARKER_EVERY } from '../minigames/longjump.js';

const MARKERS = 30; // how many markers are drawn after the lip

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

export function drawMiniWorld(ctx, mini, view, t) {
  if (mini.kind === 'longjump') drawMarkers(ctx, mini, view);
  if (mini.kind === 'coinrush') {
    for (const can of mini.cans) {
      const x = view.sx(can.x);
      if (!can.got && x > -10 && x < view.W + 10) drawCan(ctx, view, can, t);
    }
  }
}
