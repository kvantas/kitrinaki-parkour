// Level objects: moving platforms, seesaws, bridges, boost and spring pads, elevators, launch
// buttons, drawbridges and upgrade signs.
// Rotating parts are pre-rendered sprites drawn rotated (like the car), the rest is plain pixels.

import { groundAt } from '../game/terrain.js';
import { makeCanvas } from './sprites.js';
import { drawRopeBridge } from './ropebridge.js';

const PX = 16;
const lerp = (a, b, t) => a + (b - a) * t;

// Position and angle of a body between its last two physics steps.
export function interpolated(b, alpha) {
  return {
    x: lerp(b.prevX ?? b.x, b.x, alpha), y: lerp(b.prevY ?? b.y, b.y, alpha),
    angle: lerp(b.prevAngle ?? b.angle, b.angle, alpha),
  };
}

const sprites = new Map();
function sprite(key, w, h, paint) {
  let s = sprites.get(key);
  if (!s) {
    s = makeCanvas(w, h);
    paint(s.getContext('2d'), w, h);
    sprites.set(key, s);
  }
  return s;
}
const rect = (g, color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };

// ── platform ──────────────────────────────────────────────
const platformSprite = w => sprite(`platform${w}`, Math.round(w * PX), 6, (g, W) => {
  rect(g, '#8e98a8', 0, 0, W, 6);
  rect(g, '#c4ccd8', 0, 0, W, 1);
  rect(g, '#6c7684', 0, 4, W, 1);
  rect(g, '#454c58', 0, 5, W, 1);
  for (let x = 14; x < W - 14; x += 12) { rect(g, '#454c58', x, 2, 2, 2); rect(g, '#c4ccd8', x, 2, 1, 1); }
  for (const x0 of [0, W - 8]) {  // hazard stripes on both ends
    for (let y = 1; y < 5; y++) for (let x = 0; x < 8; x++) rect(g, ((x + y) >> 2) & 1 ? '#2a2630' : '#f2c230', x0 + x, y, 1, 1);
  }
});

// ── seesaw ────────────────────────────────────────────────
// Plank with the same trapezoid as its physics shape: full length on top, tapered underneath.
const seesawSprite = ({ len, thick, taper }) => sprite(`seesaw${len}`, Math.round(len * PX), Math.max(4, Math.round(thick * PX)), (g, W, H) => {
  for (let y = 0; y < H; y++) {
    const inset = Math.round(taper * PX * y / (H - 1));
    rect(g, y === 0 ? '#d8a06a' : y === H - 1 ? '#744a22' : '#b07840', inset, y, W - 2 * inset, 1);
  }
  for (let x = 20; x < W - 12; x += 24) rect(g, '#744a22', x, 1, 1, H - 2);
});

function drawStand(ctx, run, view, pivot) {
  const x = view.sx(pivot.x), top = view.sy(pivot.y) + 2, bottom = view.sy(groundAt(run.terrain, pivot.x).y);
  const span = Math.max(1, bottom - top);
  for (let y = top; y < bottom; y++) {
    const hw = 1 + Math.round(8 * (y - top) / span);
    rect(ctx, '#744a22', x - hw - 1, y, 3, 1); rect(ctx, '#744a22', x + hw - 1, y, 3, 1);
    rect(ctx, '#a06a38', x - hw, y, 1, 1); rect(ctx, '#a06a38', x + hw, y, 1, 1);
  }
  rect(ctx, '#744a22', x - 5, top + (span * 0.6 | 0), 11, 2);          // cross brace
  rect(ctx, '#454c58', x - 12, bottom - 1, 25, 2);                     // foot plate
}

function drawSeesaw(ctx, run, o, view, alpha) {
  const u = o.body.userData, p = interpolated(o.body, alpha), spr = seesawSprite(u);
  if (Math.abs(view.sx(u.pivot.x) - view.W / 2) > view.W / 2 + spr.width / 2) return;
  drawStand(ctx, run, view, u.pivot);
  ctx.save();
  ctx.translate(view.sx(p.x), view.sy(p.y));
  ctx.rotate(-p.angle);
  ctx.drawImage(spr, -(spr.width >> 1), -(spr.height >> 1));
  ctx.restore();
  rect(ctx, '#454c58', view.sx(u.pivot.x) - 2, view.sy(u.pivot.y) - 2, 5, 5);   // pivot bolt
  rect(ctx, '#c4ccd8', view.sx(u.pivot.x) - 1, view.sy(u.pivot.y) - 1, 2, 2);
}

// ── bridge ────────────────────────────────────────────────
const plankSprite = w => sprite(`plank${w}`, Math.round(w * PX), 6, (g, W) => {
  rect(g, '#b07840', 0, 0, W, 6);
  rect(g, '#d8a06a', 0, 0, W, 1);
  rect(g, '#744a22', 0, 5, W, 1);
  rect(g, '#744a22', 0, 0, 1, 6); rect(g, '#744a22', W - 1, 0, 1, 6);
  rect(g, '#454c58', 2, 2, 1, 1); rect(g, '#454c58', W - 3, 2, 1, 1);
});

function drawBridge(ctx, run, o, view, alpha) {
  const { x, len } = o.def, left = view.sx(x), right = view.sx(x + len);
  if (right < -8 || left > view.W + 8) return;
  const intact = o.planks.every(p => p.body.type === 'kinematic');
  const posts = [[x - 0.05, -1], [x + len + 0.05, 1]].map(([px, side]) => {
    const px2 = view.sx(px), top = view.sy(groundAt(run.terrain, px).y) - 14;
    rect(ctx, '#744a22', px2 - 1, top, 3, 16); rect(ctx, '#a06a38', px2 - 1, top, 1, 16);
    if (!intact) rect(ctx, '#e0d0a0', px2 - side, top + 1, 1, 5);   // rope stub left hanging
    return { x: px2, top: top + 1 };
  });
  if (intact) {   // hand rope sagging between the posts
    const span = posts[1].x - posts[0].x;
    for (let i = 0; i <= span; i++) rect(ctx, '#e0d0a0', posts[0].x + i, posts[0].top + Math.round(4 * Math.sin(Math.PI * i / span)), 1, 1);
  }
  for (const p of o.planks) {
    const b = interpolated(p.body, alpha), spr = plankSprite(p.body.userData.w);
    ctx.save();
    ctx.translate(view.sx(b.x), view.sy(b.y));
    ctx.rotate(-b.angle);
    ctx.drawImage(spr, -(spr.width >> 1), -(spr.height >> 1));
    ctx.restore();
  }
}

// ── boost pad ─────────────────────────────────────────────
// A dark pad on the ground with chevrons running forward; brighter while a wheel is on it.
function drawBoost(ctx, run, o, view, t) {
  const { x, len } = o.d, x0 = view.sx(x), x1 = view.sx(x + len), { W, camPxX } = view;
  if (x1 < 0 || x0 > W) return;
  const rows = [];
  for (let c = x0; c <= x1; c++) {
    const gy = view.sy(groundAt(run.terrain, (camPxX + c - W / 2 + 0.5) / PX).y);
    rows.push(gy);
    if (c < 0 || c >= W) continue;
    rect(ctx, c === x0 || c === x1 ? '#f2c230' : '#2a2e3a', c, gy - 3, 1, 6);
    rect(ctx, '#5a6070', c, gy - 3, 1, 1);
    if (o.on) { ctx.globalAlpha = 0.3; rect(ctx, '#7adcff', c, gy - 9, 1, 6); ctx.globalAlpha = 1; }
  }
  const span = x1 - x0 - 8;
  for (let i = 0; i < Math.floor(span / 10) + 1; i++) {
    const cx = x0 + 2 + (i * 10 + Math.floor(t * (o.on ? 36 : 20))) % span;
    ctx.fillStyle = o.on ? '#ffffff' : '#4ab8ff';
    [0, 1, 2, 1, 0].forEach((dx, r) => ctx.fillRect(cx + dx, rows[cx + dx - x0] - 3 + r, 1, 1));
  }
}

// ── spring pad ────────────────────────────────────────────
// Coil heights in px: resting, squashed (right after the launch), overshoot, settling.
const SPRING_REST = 6;
function springHeight(o) {
  const age = 1 - o.cooldown;   // cooldown counts down from 1 s after a launch
  if (o.cooldown === 0 || age > 0.4) return SPRING_REST;
  return age < 0.07 ? 2 : age < 0.2 ? 10 : 8;
}

const springSprite = (w, h) => sprite(`spring${w}x${h}`, w, h + 5, (g, W, H) => {
  rect(g, '#2a2630', 0, H - 2, W, 2);                          // base
  for (let y = 2; y < H - 2; y++) {                            // coil: slanted bars
    for (let x = 6; x < W - 6; x++) if ((x + 2 * y) % 6 < 3) rect(g, '#c4ccd8', x, y, 1, 1); else rect(g, '#454c58', x, y, 1, 1);
  }
  rect(g, '#ff6a50', 0, 0, W, 1);                              // plate
  rect(g, '#c42020', 0, 1, W, 2);
  for (let x = 2; x < W - 2; x += 6) rect(g, '#ffd21f', x, 1, 3, 1);
});

function drawSpring(ctx, run, o, view) {
  const { x, len } = o.d, cx = x + len / 2;
  if (Math.abs(view.sx(cx) - view.W / 2) > view.W / 2 + 24) return;
  const g = groundAt(run.terrain, cx), spr = springSprite(Math.round(len * PX), springHeight(o));
  ctx.save();
  ctx.translate(view.sx(cx), view.sy(g.y) + 1);
  ctx.rotate(-g.angle);
  ctx.drawImage(spr, -(spr.width >> 1), -spr.height);
  ctx.restore();
}

const SLICK = { ice: ['#d8f4ff', '#9ad8f0'], oil: ['#b48cf0', '#5cc8d0'], glass: ['#ffd0e0', '#c86c94'] };

// ── elevator ──────────────────────────────────────────────
// The platform between two guide rails, hanging from a beam above the top ledge.
function drawElevator(ctx, run, o, view, alpha) {
  const { w, rise } = o.d, b = interpolated(o.body, alpha);
  const x0 = view.sx(b.x - w / 2), x1 = view.sx(b.x + w / 2);
  if (x1 < -4 || x0 > view.W + 4) return;
  const top = view.sy(o.y0 + rise + 3.2), base = Math.min(view.H, view.sy(o.y0 - 40));
  for (const x of [x0 - 2, x1]) { rect(ctx, '#454c58', x, top, 2, base - top); rect(ctx, '#8e98a8', x, top, 1, base - top); }
  rect(ctx, '#454c58', x0 - 4, top - 3, x1 - x0 + 8, 3);                      // beam
  rect(ctx, '#f2c230', x0 - 4, top - 3, x1 - x0 + 8, 1);
  const py = view.sy(b.y + 0.2);
  for (const x of [x0 + 3, x1 - 4]) rect(ctx, '#2a2630', x, top, 1, py - top); // cables
  ctx.drawImage(platformSprite(w), x0, py);
  const slick = SLICK[o.body.userData.surface];
  if (slick) { rect(ctx, slick[0], x0, py, x1 - x0, 2); rect(ctx, slick[1], x0, py + 2, x1 - x0, 1); }
  if (o.state === 'down') {                                                    // lamp: green = step on
    rect(ctx, (o.timer > 0 ? '#ffd21f' : '#5ae06a'), Math.round((x0 + x1) / 2) - 1, top - 2, 3, 1);
  }
}

// ── launch button (piston) ────────────────────────────────
function drawPiston(ctx, run, o, view, alpha, t) {
  const { w } = o.d, b = interpolated(o.body, alpha);
  const x0 = view.sx(b.x - w / 2), x1 = view.sx(b.x + w / 2);
  if (x1 < -4 || x0 > view.W + 4) return;
  const py = view.sy(b.y + 0.2), cx = Math.round((x0 + x1) / 2);
  const foot = Math.min(view.H, view.sy(o.y0 - 40));
  rect(ctx, '#454c58', cx - 4, py + 6, 9, foot - py);                           // rod
  rect(ctx, '#c4ccd8', cx - 3, py + 6, 2, foot - py);
  ctx.drawImage(platformSprite(w), x0, py);
  const lit = o.state === 'armed' ? (Math.floor(t * 16) & 1) : o.state === 'ready';
  rect(ctx, '#2a2630', cx - 5, py - 3, 11, 3);                                 // the button
  rect(ctx, lit ? '#ff4030' : '#7a2020', cx - 4, py - 3, 9, 2);
  rect(ctx, lit ? '#ffb0a0' : '#a03030', cx - 3, py - 3, 3, 1);
}

// ── drawbridge ────────────────────────────────────────────
const bridgePlateSprite = w => sprite(`dbridge${w}`, Math.round(w * PX), 6, (g, W) => {
  rect(g, '#6c7684', 0, 0, W, 6);
  rect(g, '#c4ccd8', 0, 0, W, 1);
  rect(g, '#454c58', 0, 5, W, 1);
  for (let x = 6; x < W - 10; x += 8) rect(g, '#8e98a8', x, 2, 4, 2);
  for (let y = 1; y < 5; y++) for (let x = 0; x < 8; x++) rect(g, ((x + y) >> 2) & 1 ? '#2a2630' : '#f2c230', W - 8 + x, y, 1, 1);
});

function drawDrawbridge(ctx, run, o, view, alpha) {
  const { x, len, button } = o.d;
  const bx = view.sx(button);
  if (bx > -10 && bx < view.W + 10) {                                         // button plate + lamp post
    const gy = view.sy(groundAt(run.terrain, button).y), on = o.pressed;
    rect(ctx, '#2a2630', bx - 7, gy - 2, 14, 2);
    rect(ctx, on ? '#3ab050' : '#d03020', bx - 6, gy - (on ? 1 : 2), 12, 1);
    rect(ctx, '#454c58', bx + 9, gy - 14, 2, 14);
    rect(ctx, on ? '#5ae06a' : '#ff4030', bx + 8, gy - 17, 4, 3);
  }
  const b = interpolated(o.body, alpha), w = o.body.userData.w;
  if (view.sx(b.x + w / 2) < -4 || view.sx(b.x - w / 2) > view.W + 4 || view.sx(x + len) < -4) return;
  ctx.drawImage(bridgePlateSprite(w), view.sx(b.x - w / 2), view.sy(b.y + 0.2));
}

// ── hold bridge ───────────────────────────────────────────
// The deck on its hinge, and the pressure plate with a lamp: red = up, yellow = moving, green = down, blinking just before it goes.
function drawHold(ctx, run, o, view, alpha, t) {
  const { x, len, button, plate, hold } = o.d, x0 = view.sx(button - plate / 2), x1 = view.sx(button + plate / 2);
  if (x1 > -20 && x0 < view.W + 20) {
    const gy = view.sy(groundAt(run.terrain, button).y), sink = o.pressed ? 1 : 0;
    rect(ctx, '#2a2630', x0 - 1, gy - 2, x1 - x0 + 2, 3);
    for (let px = x0; px < x1; px++) rect(ctx, (px - x0) % 10 < 5 ? '#f2c230' : '#d03020', px, gy - 3 + sink, 1, 2);
    const leaving = !o.pressed && o.p > 0 && o.away > hold - 0.5 && Math.floor(t * 12) % 2;
    rect(ctx, '#454c58', x1 + 4, gy - 16, 2, 16);
    rect(ctx, '#2a2630', x1 + 2, gy - 21, 6, 6);
    rect(ctx, o.p <= 0 || leaving ? '#ff4030' : o.p < 1 ? '#ffd21f' : '#5ae06a', x1 + 3, gy - 20, 4, 4);
  }
  if (view.sx(x + len) < -60 || view.sx(x) > view.W + 60) return;
  const b = interpolated(o.body, alpha), spr = bridgePlateSprite(o.w), hx = view.sx(o.hinge.x), hy = view.sy(o.hinge.y);
  rect(ctx, '#454c58', hx + 2, hy - 26, 3, 26); rect(ctx, '#8e98a8', hx + 2, hy - 26, 1, 26);   // mast with the cable to the deck
  const cos = Math.cos(b.angle), sin = Math.sin(b.angle), tip = { x: view.sx(b.x - o.w * 0.35 * cos), y: view.sy(b.y - o.w * 0.35 * sin) - 3 };
  const n = Math.max(1, Math.abs(tip.x - hx), Math.abs(tip.y - hy + 26));
  for (let i = 0; i <= n; i++) rect(ctx, '#2a2630', Math.round(hx + 3 + (tip.x - hx - 3) * i / n), Math.round(hy - 25 + (tip.y - hy + 25) * i / n), 1, 1);
  ctx.save();
  ctx.translate(view.sx(b.x), view.sy(b.y));
  ctx.rotate(-b.angle);
  ctx.drawImage(spr, -(spr.width >> 1), -(spr.height >> 1));
  ctx.restore();
  rect(ctx, '#2a2630', hx - 2, hy, 6, 6); rect(ctx, '#c4ccd8', hx - 1, hy + 1, 2, 2);
}

// ── upgrade gate sign ─────────────────────────────────────
// Yellow board on a post: a gear (engine), a tyre (grip) or a spring (suspension), then one pip per level needed.
const gateSprite = (need, level) => sprite(`gate${need}${level}`, 12 + 5 * level, 12, (g, W, H) => {
  rect(g, '#2a2630', 0, 0, W, H);
  rect(g, '#f2c230', 1, 1, W - 2, H - 2);
  const icon = {
    engine: ['.#.#.', '#####', '##.##', '#####', '.#.#.'],
    grip: ['.###.', '#...#', '#.#.#', '#...#', '.###.'],
    suspension: ['#####', '...#.', '.#...', '...#.', '#####'],
  }[need];
  icon.forEach((row, y) => [...row].forEach((c, x) => c === '#' && rect(g, '#2a2630', 3 + x, 3 + y, 1, 1)));
  for (let i = 0; i < level; i++) rect(g, '#c42020', 11 + 5 * i, 4, 3, 4);
});

function drawGate(ctx, run, o, view) {
  const { x, need, level } = o.d, sx = view.sx(x);
  if (sx < -40 || sx > view.W + 10) return;
  const gy = view.sy(groundAt(run.terrain, x).y), spr = gateSprite(need, level);
  rect(ctx, '#454c58', sx - 1, gy - 22, 2, 22);
  ctx.drawImage(spr, sx - (spr.width >> 1), gy - 32);
}

export function drawObjects(ctx, run, view, alpha, t, pal) {
  for (const o of run.objects) {
    switch (o.def.type) {
      case 'platform': {
        const b = interpolated(o.body, alpha), spr = platformSprite(o.d.w);
        ctx.drawImage(spr, view.sx(b.x - o.d.w / 2), view.sy(b.y + 0.2));
        break;
      }
      case 'seesaw': drawSeesaw(ctx, run, o, view, alpha); break;
      case 'bridge': drawBridge(ctx, run, o, view, alpha); break;
      case 'rope': drawRopeBridge(ctx, run, o, view, alpha, pal, t); break;
      case 'boost': drawBoost(ctx, run, o, view, t); break;
      case 'spring': drawSpring(ctx, run, o, view); break;
      case 'elevator': drawElevator(ctx, run, o, view, alpha); break;
      case 'piston': drawPiston(ctx, run, o, view, alpha, t); break;
      case 'drawbridge': drawDrawbridge(ctx, run, o, view, alpha); break;
      case 'hold': drawHold(ctx, run, o, view, alpha, t); break;
      case 'gate': drawGate(ctx, run, o, view); break;
    }
  }
}
