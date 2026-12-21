// Ambient weather per world: pollen, blowing sand, snow, rain or rising embers.
// Stateless: every flake's position is a function of time and the camera, so nothing is stored.
// Layer 0 (small, slow, far) is drawn behind the ground, layer 1 (bigger, nearer) over everything.

import { hash } from './hash.js';

const PAD = 16;
const mod = (a, n) => ((a % n) + n) % n;

// count per layer · drift (px/s) · parallax per layer · how each flake is drawn
const KINDS = {
  pollen: { count: [10, 5], vx: -6, vy: 4, sway: 4, colors: ['#fff8c0', '#ffffff'], draw: dot },
  sand: { count: [26, 10], vx: -150, vy: 6, sway: 1, colors: ['#fff0c8', '#f6d48a'], draw: streak },
  snow: { count: [46, 16], vx: -8, vy: 20, sway: 5, colors: ['#ffffff', '#eaf4ff'], draw: dot },
  rain: { count: [40, 14], vx: -50, vy: 220, sway: 0, colors: ['#c4ccd8', '#e0e6ee'], draw: drop },
  embers: { count: [26, 10], vx: -10, vy: -24, sway: 6, colors: ['#ffc030', '#ff6a20', '#fff0a0'], draw: ember },
};

function dot(ctx, x, y, layer) { ctx.fillRect(x, y, layer + 1, layer + 1); }
function streak(ctx, x, y, layer, i) { ctx.fillRect(x, y, i % 3 ? 1 : 3 + layer * 2, 1); }
function drop(ctx, x, y, layer) { ctx.fillRect(x, y, 1, 3 + layer * 2); ctx.fillRect(x - 1, y + 3 + layer * 2, 1, 2); }
function ember(ctx, x, y, layer, i, t) {
  if (Math.sin(t * 9 + i * 1.7) > 0.6) return;   // flicker
  ctx.fillRect(x, y, layer + 1, layer + 1);
}

// Raindrops bursting on the ground, moving with it.
const SPLASHES = 16, SPLASH_LIFE = 0.3;
function drawSplashes(ctx, tops, view, t) {
  ctx.fillStyle = '#d8e0f0';
  for (let i = 0; i < SPLASHES; i++) {
    const phase = t / SPLASH_LIFE + hash(i + 60), n = Math.floor(phase), f = phase - n;
    const x = Math.floor(mod(hash(i * 31 + n * 977) * view.W - view.camPxX, view.W)), y = tops[x];
    if (!(y < view.H)) continue;
    if (f < 0.35) ctx.fillRect(x, y - 1, 1, 1);
    else { const r = f < 0.7 ? 1 : 2; ctx.fillRect(x - r, y - 1 - r, 1, 1); ctx.fillRect(x + r, y - 1 - r, 1, 1); }
  }
}

// `tops`: the ground's top in every screen column; layer 1 stops there instead of falling
// through the earth (over pits it goes on).
export function drawWeather(ctx, kind, view, t, layer, tops = null) {
  const k = KINDS[kind];
  if (!k) return;
  const Wp = view.W + 2 * PAD, Hp = view.H + 2 * PAD, f = layer ? 1 : 0.45, speed = layer ? 1.3 : 0.7;
  ctx.globalAlpha = layer ? 0.9 : 0.6;
  for (let i = 0; i < k.count[layer]; i++) {
    const s = i * 13 + layer * 7001, v = 0.7 + 0.6 * hash(s + 3);
    const x = mod(hash(s + 1) * Wp + k.vx * speed * v * t - view.camPxX * f, Wp) - PAD + Math.round(Math.sin(t * 1.3 + i) * k.sway);
    const y = mod(hash(s + 2) * Hp + k.vy * speed * v * t + view.camPxY * f, Hp) - PAD;
    if (tops && y + (kind === 'rain' ? 6 : 1) > tops[Math.max(0, Math.min(view.W - 1, Math.round(x)))]) continue;
    ctx.fillStyle = k.colors[i % k.colors.length];
    k.draw(ctx, Math.round(x), Math.round(y), layer, i, t);
  }
  if (tops && kind === 'rain') drawSplashes(ctx, tops, view, t);
  ctx.globalAlpha = 1;
}
