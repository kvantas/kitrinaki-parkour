// Rope bridges (game/ropebridge.js) with some depth: a deck of planks seen slightly from above, a
// rope rail behind the car and one in front of it, tied to posts in the style of the world.

import { groundAt } from '../game/terrain.js';
import { interpolated } from './objects.js';
import { rect } from './pixels.js';
import { hash } from './hash.js';
import { makeCanvas } from './sprites.js';

const PX = 16;
const DEEP = 6;                  // px of deck seen from above
const SKEW = 1.3;                // px to the right for every px further back
const NEAR = 2;                  // px the near edge lies below the line the wheels run on
const RAIL = 15;                 // px from the deck to the rail
const POST = 27;                 // height of the posts (px)
const RAMP = { before: 8, after: 6 };   // m of the ramps (levels/gates.js ropePieces)

// planks: dark edge, then three tones a plank may have · rope: dark, light · post: shade, body, light
const STYLES = {
  country: { planks: ['#5a3820', '#a06c3c', '#b47c48', '#8e5e34'], top: '#d8a870', rope: ['#8a6a3c', '#dcc088'], post: ['#5a3820', '#8e5e34', '#c08c54'], flag: '#d8483c' },
  desert: { planks: ['#6a4024', '#b48450', '#c4945c', '#a07444'], top: '#ecc890', rope: ['#94703c', '#ecd4a0'], post: ['#6a4024', '#a87444', '#d8a868'], flag: '#3c9ca0' },
  snow: { planks: ['#3c3440', '#7c6458', '#8e7466', '#6c564c'], top: '#eef6ff', rope: ['#6c7c98', '#dce8f8'], post: ['#3c3440', '#6c564c', '#a08878'], cap: '#ffffff', flag: '#d8483c' },
  city: { planks: ['#33323c', '#8a6c4c', '#9a7a56', '#7a5e42'], top: '#c8a880', rope: ['#4c566c', '#b4c0d4'], post: ['#2c3450', '#5c6884', '#98a8c4'], lamp: '#ffe2a0' },
  moon: { planks: ['#343a5c', '#8088ac', '#929ac0', '#6e769a'], top: '#d0d8f0', rope: ['#5c6890', '#d8e4ff'], post: ['#343a5c', '#8088ac', '#d8e0f4'], lamp: '#7ae8ff' },
  volcano: { planks: ['#1c1418', '#5c443c', '#6c5046', '#4c3832'], top: '#9c7c6c', rope: ['#3c343c', '#94868c'], post: ['#1c1418', '#443438', '#7c6664'], lamp: '#ff9a40' },
};
const styleOf = pal => STYLES[pal.scene] ?? STYLES.country;

// Line of deck points on the screen, one per knot, from the drawn position of the timbers.
function knotsOnScreen(o, view, alpha) {
  const points = o.timbers.map(body => {
    const b = interpolated(body, alpha), { w, thick } = body.userData, cos = Math.cos(b.angle), sin = Math.sin(b.angle);
    return [-1, 1].map(s => ({ x: view.sx(b.x + s * w / 2 * cos - thick / 2 * sin), y: view.sy(b.y + s * w / 2 * sin + thick / 2 * cos) }));
  });
  return points.map((p, i) => (i ? { x: Math.round((p[0].x + points[i - 1][1].x) / 2), y: Math.round((p[0].y + points[i - 1][1].y) / 2) } : p[0])).concat(points[points.length - 1][1]);
}

// Planks and lengths of rope are painted once for every slope they are seen at, then reused.
const PAD = 14;
const pictures = new Map();
function picture(ctx, style, kind, w, dy, variant, x, y, paint) {
  let set = pictures.get(style);
  if (!set) pictures.set(style, set = new Map());
  const key = ((kind * 64 + w) * 256 + dy + 128) * 16 + variant;
  let cv = set.get(key);
  if (!cv) {
    set.set(key, cv = makeCanvas(w + 2 * PAD, Math.abs(dy) + 2 * PAD));
    const g = cv.getContext('2d');
    g.translate(PAD, PAD + Math.max(0, -dy));
    paint(g);
  }
  ctx.drawImage(cv, x - PAD, y - PAD - Math.max(0, -dy));
}

// One plank from (x0, y0) to (x1, y1), both on the line of the wheels.
const VARIANTS = 12;
function plank(ctx, style, x0, y0, x1, y1, seed) {
  const w = Math.min(60, Math.max(1, x1 - x0)), dy = Math.max(-100, Math.min(100, y1 - y0)), variant = seed % VARIANTS;
  picture(ctx, style, 0, w, dy, variant, x0, y0, g => paintPlank(g, style, 0, 0, w, dy, variant + 1));
}

function paintPlank(ctx, style, x0, y0, x1, y1, seed) {
  const n = Math.max(1, x1 - x0), tone = style.planks[1 + Math.floor(hash(seed) * 3)], dark = style.planks[0];
  for (let i = 0; i < n; i++) {
    const x = x0 + i, y = Math.round(y0 + (y1 - y0) * i / n) + NEAR, end = i === 0 || i === n - 1;
    for (let k = DEEP; k >= 0; k--) {
      if (i === n - 1 && k > 0) continue;                                    // the gap to the next plank
      const grain = hash(seed * 31 + Math.floor(i / 5) * 7 + k) > 0.8;
      rect(ctx, end ? dark : k === DEEP ? style.top : grain ? dark : tone, Math.round(x + k * SKEW), y - k);
    }
    rect(ctx, i === n - 1 ? dark : style.top, x, y); rect(ctx, end ? dark : tone, x, y + 1, 1, 2); rect(ctx, dark, x, y + 3);
  }
  if (n > 8) { rect(ctx, dark, x0 + 3, y0 + NEAR + 1); rect(ctx, dark, x1 - 4, y1 + NEAR + 1); }   // nails
}

// Rope between two points with a twist in it, hanging through by `sag` px.
function rope(ctx, [dark, light], x0, y0, x1, y1, sag = 0) {
  const n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) {
    const f = i / n, x = Math.round(x0 + (x1 - x0) * f), y = Math.round(y0 + (y1 - y0) * f + sag * 4 * f * (1 - f));
    rect(ctx, dark, x, y + 1); rect(ctx, i % 3 ? light : dark, x, y);
  }
}

// Rail of one side: rope from post to post along the knots, with a hanger to every second knot.
function rail(ctx, style, knots, dx, dy) {
  const top = (p, j) => p.y + dy - RAIL - Math.round(4 * Math.pow(Math.abs(j / (knots.length - 1) - 0.5) * 2, 6));
  for (let j = 0; j + 1 < knots.length; j++) {
    const x = knots[j].x + dx, y = top(knots[j], j), w = Math.min(60, Math.max(1, knots[j + 1].x + dx - x)), h = Math.max(-100, Math.min(100, top(knots[j + 1], j + 1) - y));
    picture(ctx, style, 1, w, h, 0, x, y, g => rope(g, style.rope, 0, 0, w, h));
  }
  for (let j = 2; j < knots.length - 1; j += 2) {
    const { x, y } = knots[j], t = top(knots[j], j);
    rect(ctx, style.rope[0], x + dx, t + 1, 1, y + dy - t); rect(ctx, style.rope[1], x + dx, t, 2, 2); rect(ctx, style.rope[0], x + dx - 1, y + dy - 1, 3, 2);
  }
}

function post(ctx, style, x, y, side, t) {
  const [shade, body, light] = style.post;
  rope(ctx, style.rope, x, y - POST + 4, x + side * 22, y + 1, 2);              // stay to the ground
  rect(ctx, '#17131f', x - 3, y - POST - 1, 7, POST + 4);
  rect(ctx, body, x - 2, y - POST, 5, POST + 2); rect(ctx, light, x - 2, y - POST, 1, POST + 2); rect(ctx, shade, x + 2, y - POST, 1, POST + 2);
  for (const h of [RAIL + 5, RAIL + 2, 4]) { rect(ctx, style.rope[0], x - 3, y - h, 7, 2); rect(ctx, style.rope[1], x - 3, y - h, 7, 1); }   // lashings
  if (style.cap) { rect(ctx, style.cap, x - 3, y - POST - 3, 7, 3); rect(ctx, style.cap, x - 2, y - POST - 4, 5, 1); }
  if (style.lamp) {
    rect(ctx, '#17131f', x - 2, y - POST - 6, 5, 5); rect(ctx, style.lamp, x - 1, y - POST - 5, 3, 3); rect(ctx, '#ffffff', x, y - POST - 4);
    ctx.globalAlpha = 0.18; rect(ctx, style.lamp, x - 5, y - POST - 8, 11, 9); rect(ctx, style.lamp, x - 3, y - POST - 10, 7, 13); ctx.globalAlpha = 1;
  }
  if (style.flag) for (let i = 0; i < 8; i++) rect(ctx, i % 4 === 3 ? '#ffffff' : style.flag, x + 1 + i, y - POST - 5 + Math.round(Math.sin(t * 6 - i * 0.7)), 1, 5 - (i >> 1));
}

const FAR = { x: Math.round(DEEP * SKEW), y: NEAR - DEEP };   // from the wheel line to the far edge
const seen = (o, view) => {
  const { x, len } = o.def;
  return view.sx(x + len + RAMP.after) > -30 && view.sx(x - RAMP.before) < view.W + 30;
};

// Snapped: the timbers tumble down and the ropes hang from their posts.
function drawBroken(ctx, run, o, view, alpha, pal, t) {
  const style = styleOf(pal), { x, len } = o.def;
  for (const [m, side] of [[x, -1], [x + len, 1]]) {
    const px = view.sx(m) + side * 3, py = view.sy(groundAt(run.terrain, m + side * 0.05).y);
    post(ctx, style, px, py + NEAR, side, t);
    for (const h of [RAIL, 2]) rope(ctx, style.rope, px, py - h, px - side * 9 + Math.round(2 * Math.sin(t * 3 + h)), py - h + 34);
  }
  for (const [i, body] of o.timbers.entries()) {
    const b = interpolated(body, alpha), w = Math.round(body.userData.w * PX), y = view.sy(b.y);
    if (y > view.H + 20) continue;
    ctx.save();
    ctx.translate(view.sx(b.x), y);
    ctx.rotate(-b.angle);
    rect(ctx, style.planks[0], -(w >> 1), -2, w, 5); rect(ctx, style.planks[1 + i % 3], -(w >> 1) + 1, -1, w - 2, 3); rect(ctx, style.top, -(w >> 1) + 1, -2, w - 2, 1);
    ctx.restore();
  }
}

// Behind the car: far posts and rail, the planked ramps and the deck.
export function drawRopeBridge(ctx, run, o, view, alpha, pal, t) {
  if (!seen(o, view)) return;
  if (o.broken) return drawBroken(ctx, run, o, view, alpha, pal, t);
  const style = styleOf(pal), { x, len } = o.def, knots = knotsOnScreen(o, view, alpha), ends = [knots[0], knots[knots.length - 1]];
  post(ctx, style, ends[0].x + FAR.x - 3, ends[0].y + FAR.y, -1, t); post(ctx, style, ends[1].x + FAR.x + 3, ends[1].y + FAR.y, 1, t + 1);
  rail(ctx, style, knots, FAR.x, FAR.y);
  const ground = m => view.sy(groundAt(run.terrain, m).y);
  for (const [from, to] of [[x - RAMP.before, x], [x + len, x + len + RAMP.after]]) {
    for (let m = from, i = 0; m < to - 0.01; m++, i++) plank(ctx, style, view.sx(m), ground(m + 0.02), view.sx(m + 1), ground(m + 0.98), Math.round(from) + i);
  }
  for (let j = 0; j + 1 < knots.length; j++) plank(ctx, style, knots[j].x, knots[j].y, knots[j + 1].x, knots[j + 1].y, j * 5 + 3);
}

// In front of the car: the near rail and posts.
export function drawRopeFront(ctx, run, view, alpha, pal, t) {
  for (const o of run.objects) {
    if (o.def.type !== 'rope' || o.broken || !seen(o, view)) continue;
    const style = styleOf(pal), knots = knotsOnScreen(o, view, alpha), a = knots[0], b = knots[knots.length - 1];
    rail(ctx, style, knots, 0, NEAR);
    post(ctx, style, a.x - 3, a.y + NEAR + 1, -1, t + 0.4); post(ctx, style, b.x + 3, b.y + NEAR + 1, 1, t + 1.6);
  }
}
