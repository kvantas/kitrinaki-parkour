// In-game display drawn on the canvas with the bitmap font: time, coins, speed, trick labels.

import { drawLabel, textWidth } from './font.js';
import { getSprites } from './sprites.js';
import { hash } from './hash.js';

export const counterAt = W => [W / 2 - 26, 9];   // where collected coins fly to
const POPUP = { y: 52, rise: 14, life: 2.2, gap: 12 };
const BAR = { w: 40, segments: 10 };

const box = (ctx, color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };

function clock(ctx, x, y, t) {
  box(ctx, '#1a1423', x + 1, y - 1, 7, 11); box(ctx, '#1a1423', x - 1, y + 1, 11, 7); box(ctx, '#1a1423', x, y, 9, 9);
  box(ctx, '#ffffff', x + 2, y, 5, 9); box(ctx, '#ffffff', x, y + 2, 9, 5); box(ctx, '#ffffff', x + 1, y + 1, 7, 7);
  box(ctx, '#1a1423', x + 4, y + 2, 1, 3);
  const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][Math.floor(t ?? 0) % 4];   // the hand ticks round
  box(ctx, '#e03a30', x + 4 + dx, y + 4 + dy, 1, 1); box(ctx, '#e03a30', x + 4 + 2 * dx, y + 4 + 2 * dy, 1, 1);
}

// Speed as a row of blocks: green, yellow, red.
function speedBar(ctx, right, y, share) {
  const x = right - BAR.w, lit = Math.round(share * BAR.segments);
  box(ctx, '#1a1423', x - 1, y - 1, BAR.w + 1, 5);
  for (let i = 0; i < BAR.segments; i++) {
    const on = i < lit, color = i < 6 ? '#5ad06a' : i < 8 ? '#ffd21f' : '#ff5a3c';
    box(ctx, on ? color : '#4a3c5c', x + i * 4, y, 3, 3);
    if (on) box(ctx, '#ffffff', x + i * 4, y, 3, 1);
  }
}

export class Hud {
  constructor() { this.reset(); }
  reset() { this.popups = []; this.coins = null; this.bump = -9; this.t = 0; }

  popup(text, coins) { this.popups.push({ text, coins, age: 0 }); }

  // inset: px kept free at the [left, right] edge (a phone's notch)
  // d: { time (string or null), coins, total, bonus, info (replaces the coin counter), big, kmh, speedShare }
  draw(ctx, run, d, dt, [left, right] = [0, 0]) {
    const { width: W } = ctx.canvas, [cx, cy] = counterAt(W), edge = W - 6 - right;
    this.t += dt;
    if (d.time !== null) { clock(ctx, left + 5, 5, run.time); drawLabel(ctx, d.time, left + 18, 6); }

    if (d.info) drawLabel(ctx, d.info, W / 2, 6, { align: 0.5 });
    else {
      if (this.coins !== null && d.coins > this.coins) this.bump = this.t + 0.4;   // when the flying coin arrives
      this.coins = d.coins;
      const hop = Math.abs(this.t - this.bump) < 0.08 ? -2 : 0, all = d.total && d.coins >= d.total;
      ctx.drawImage(getSprites(run.car.spec).coin[0], cx - 6, cy - 6 + hop);
      const w = drawLabel(ctx, `${d.coins}/${d.total}`, cx + 10, 6 + hop, { color: all ? '#7dff8a' : '#ffffff' });
      if (d.bonus) drawLabel(ctx, `+${d.bonus}`, cx + 16 + w, 6, { color: '#ffd21f' });
    }

    const unit = textWidth('km/h');
    drawLabel(ctx, 'km/h', edge, 6, { align: 1, color: '#c8c0d8' });
    drawLabel(ctx, d.kmh, edge - 4 - unit, 6, { align: 1 });
    speedBar(ctx, edge, 17, d.speedShare);

    if (d.big) drawLabel(ctx, d.big, W / 2, 22, { align: 0.5, scale: 2, color: '#ffd21f' });

    this.popups.forEach((p, i) => {
      p.age += dt;
      const f = p.age / POPUP.life, pop = p.age < 0.12, y = Math.round(POPUP.y + i * POPUP.gap - f * POPUP.rise);
      if (f > 0.75 && Math.floor(p.age * 16) % 2) return;                          // blinks before it goes
      const text = `${p.text} +${p.coins}`, w = textWidth(text);
      drawLabel(ctx, text, W / 2, y - (pop ? 2 : 0), { align: 0.5, color: pop ? '#ffffff' : '#ffd21f' });
      for (const side of [-1, 1]) if (hash(Math.floor(p.age * 10) + side) > 0.4) box(ctx, '#ffffff', W / 2 + side * (w / 2 + 6) | 0, y + 2 + side, 2, 2);
    });
    this.popups = this.popups.filter(p => p.age < POPUP.life);
  }
}
