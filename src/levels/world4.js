// World 4: City / construction site («Πόλη»). Format: see world1.js; objects: src/game/objects.js.
import { jumpGate, withExtras } from './gates.js';
// Platforms the car must ride are wide (gap + 2 m) with a 2 m travel, so they are always reachable.
// Pieces may carry a `tag`; xs() gives the track x where each tagged piece starts (terrain ignores it).

const xs = pcs => {
  const at = {}, ay = {}; let x = 0, y = 0;
  for (const p of pcs) {
    if (p.tag) { at[p.tag] = x; ay[p.tag] = y; }
    x += p.type === 'loop' ? (p.len ?? 4) : p.len;
    y += p.type === 'landing' ? -p.drop : (p.rise ?? 0);
  }
  at.end = x;
  return { at, ay };
};
const ferry = (x, gap, y = 0, extra = {}) => ({ type: 'platform', x, y, w: gap + 1, dx: 1, period: 8, ...extra });
const row = (x, len, count, h) => ({ row: { x, len, count, h } });
// coins on a parabolic arc: n coins from x over len m, peak height h (min 1 at the ends)
const arc = (x, len, n, h) => Array.from({ length: n }, (_, i) => {
  const t = n === 1 ? 0.5 : i / (n - 1);
  return { x: +(x + len * t).toFixed(1), h: +(1 + (h - 1) * 4 * t * (1 - t)).toFixed(2) };
});
const kick = (rise, gapLen, tag, len = 8) => [
  { type: 'kicker', len, rise, tag },
  { type: 'gap', len: gapLen },
  { type: 'landing', len: 14 + rise * 2, drop: rise },
];
// arc of coins over a jump: kicker tag j (kick(rise, gapLen, tag, len))
const over = (x, len, gapLen, rise) => arc(x + len - 2, gapLen + 8, 5, 2.4 + rise * 0.5);
const flat = (len, tag, surface) => ({ type: 'flat', len, tag, surface });
const gap = (len, tag, rise) => ({ type: 'gap', len, tag, rise });
const lift = (rise, tag, w = 6) => gap(w, tag, rise);   // pit with an elevator (object: elev)
const push = (rise, tag) => gap(6.5, tag, rise);        // pit with a launch button (object: pist)
const down = (d, tag) => ({ type: 'landing', len: 12 + d * 2, drop: d, tag });
const elev = (a, tag, extra) => ({ type: 'elevator', x: a[tag], ...extra });
const pist = (a, tag, extra) => ({ type: 'piston', x: a[tag], ...extra });
// drawbridge over the level pit starting at tag; its button lies `back` m before it
const draw = (a, tag, len, back, extra) => ({ type: 'drawbridge', x: a[tag], len, button: a[tag] - back, ...extra });
// a coin on top of an elevator shaft / launch button flight
const shaft = (a, tag, h) => ({ x: +(a[tag] + 3).toFixed(1), h });

// ---- 4-1: first site (a drawbridge and a small lift) ----
const p1 = [
  flat(50), { type: 'hill', len: 30, height: 1.5, tag: 'h1' }, flat(30),
  gap(12, 'g1'), flat(30),
  { type: 'steps', len: 12, rise: 1.2, count: 8, tag: 's1' }, flat(20),
  ...kick(1.2, 6, 'j1'), flat(30),
  gap(12, 'd1'), flat(40),
  lift(4, 'e1'), flat(24), down(4), flat(20),
  { type: 'bumps', len: 30, height: 0.25, count: 8, tag: 'b1' }, flat(20),
  gap(14, 'g3'), flat(30),
  ...kick(1.5, 8, 'j2'), flat(30),
  { type: 'hill', len: 40, height: 3, tag: 'h3' }, flat(50),
];
const { at: a1, ay: y1 } = xs(p1);

// ---- 4-2: crumbling scaffolding, a launch button and a lift ----
const p2 = [
  flat(50), { type: 'steps', len: 12, rise: 1.8, count: 9, tag: 's1' },
  flat(30, 'f1', 'metal'), gap(14, 'g1'), flat(30, 'f2', 'wood'),
  ...kick(1.5, 8, 'j1'), flat(24),
  gap(20, 'g2'), flat(30, 'f3', 'wood'),
  push(3.5, 'u1'), flat(30), down(3.5), flat(20),
  { type: 'bumps', len: 30, height: 0.3, count: 8, tag: 'b1' }, flat(16),
  gap(24, 'g3'), flat(30, 'f4', 'wood'),
  { type: 'hill', len: 40, height: 3, tag: 'h1' }, flat(16),
  ...kick(2, 10, 'j2', 10), flat(20),
  lift(5, 'e1'), flat(24), down(5), flat(16),
  gap(18, 'g4'), flat(30, 'f5', 'metal'),
  { type: 'steps', len: 20, rise: 3, count: 15, tag: 's3' }, flat(16),
  { type: 'landing', len: 24, drop: 3, tag: 'l1' }, flat(60),
];
const { at: a2 } = xs(p2);
const bridge = (x, len, delay) => ({ type: 'bridge', x, len, delay });

// ---- 4-3: the crane (ferries, a lift, the engine gate) ----
const G3 = jumpGate(3);
const p3 = [
  flat(50), gap(16, 'g1'), flat(30), gap(16, 'g2'), flat(20),
  lift(4.5, 'e1'), flat(24), down(4.5), flat(40),
  { ...G3.pieces[0], tag: 'gt' }, ...G3.pieces.slice(1), flat(20),
  { type: 'hill', len: 30, height: 2, tag: 'h1' }, flat(16),
  gap(18, 'g3'), flat(16),
  { type: 'steps', len: 16, rise: 2.4, count: 12, tag: 's1' }, flat(16),
  gap(16, 'g4', 0), flat(14), gap(16, 'g5'), flat(20),
  push(4, 'u1'), flat(24), down(4), flat(16),
  ...kick(2.5, 14, 'j2', 10), flat(20),
  gap(20, 'g6'), flat(20),
  { type: 'landing', len: 20, drop: 2.4, tag: 'l1' }, flat(60),
];
const { at: a3, ay: y3 } = xs(p3);

// ---- 4-4: seesaws, a lift, a drawbridge and a launch button ----
const p4 = [
  flat(50), flat(10, 'q1'), flat(30),
  { type: 'steps', len: 10, rise: 1.5, count: 8, tag: 's1' }, flat(16),
  flat(12, 'q2'), flat(30),
  lift(4.5, 'e1'), flat(16), flat(10, 'q3'), flat(10), down(4.5), flat(16),
  ...kick(1.5, 8, 'j1'), flat(24),
  gap(14, 'd1'), flat(30),
  flat(10, 'q4'), flat(16), flat(10, 'q5'), flat(30),
  { type: 'bumps', len: 30, height: 0.3, count: 8, tag: 'b1' }, flat(20),
  { type: 'hill', len: 40, height: 3, tag: 'h1' }, flat(20),
  flat(14, 'q6'), flat(30),
  push(3.5, 'u1'), flat(12, 'q7'), flat(10), down(3.5), flat(20),
  ...kick(2.5, 12, 'j2', 10), flat(60),
];
const { at: a4 } = xs(p4);

// ---- 4-5: the big pipe (loops, springs, a launch button, a drawbridge) ----
const p5 = [
  flat(50), { type: 'loop', radius: 3.5, tag: 'o1' }, flat(30),
  gap(8, 'g1', 2), flat(36),
  push(3.5, 'u1'), flat(24), down(3.5), flat(16),
  { type: 'hill', len: 30, height: 2, tag: 'h1' }, flat(20),
  { type: 'loop', radius: 4, tag: 'o2' }, flat(30),
  ...kick(1.5, 8, 'j1'), flat(20),
  gap(14, 'g2'), flat(24),
  gap(14, 'd1'), flat(30),
  lift(5, 'e1'), flat(20), down(5), flat(16),
  { type: 'bumps', len: 30, height: 0.3, count: 8, tag: 'b1' }, flat(20),
  gap(8, 'g3', 2), flat(36),
  { type: 'loop', radius: 4.5, tag: 'o3' }, flat(30),
  ...kick(2.5, 12, 'j2', 10), flat(60),
];
const { at: a5 } = xs(p5);

// ---- 4-6: rush hour (jumps, ferries, lifts and buttons) ----
const p6 = [
  flat(50), { type: 'steps', len: 20, rise: 2.4, count: 16, tag: 's1' }, flat(16),
  gap(14, 'g1'), flat(24),
  ...kick(2.5, 12, 'j1', 10), flat(20),
  push(4, 'u1'), flat(20), down(4), flat(16),
  { type: 'hill', len: 40, height: 3.5, tag: 'h1' }, flat(10),
  lift(5, 'e1'), flat(20), down(5), flat(16),
  gap(18, 'g2'), flat(24),
  ...kick(3, 14, 'j2', 10), flat(20),
  { type: 'bumps', len: 36, height: 0.4, count: 10, tag: 'b1' }, flat(20),
  gap(16, 'g3'), flat(14), gap(16, 'g4'), flat(20),
  gap(14, 'd1'), flat(24),
  ...kick(3, 16, 'j3', 12), flat(20),
  { type: 'hill', len: 50, height: 4, tag: 'h3' }, flat(60),
];
const { at: a6, ay: y6 } = xs(p6);

// ---- 4-7: night shift (gate, timed drawbridge, lifts, buttons) ----
const G7 = jumpGate(4);
const p7 = [
  flat(50), gap(16, 'g1'), flat(20),
  flat(12, 'q1'), flat(24),
  gap(20, 'g2'), flat(24, undefined, 'wood'),
  lift(5, 'e1'), flat(16), down(5), flat(50),
  { ...G7.pieces[0], tag: 'gt' }, ...G7.pieces.slice(1), flat(16),
  ...kick(2.5, 12, 'j1', 10), flat(30),
  { type: 'bumps', len: 36, height: 0.4, count: 10, tag: 'b1' }, flat(40),
  push(4, 'u1'), flat(12, 'q2'), flat(10), down(4), flat(20),
  gap(14, 'd1'), flat(30),
  gap(16, 'g5'), flat(20),
  ...kick(3, 15, 'j2', 10), flat(20),
  { type: 'hill', len: 40, height: 3, tag: 'h1' }, flat(60),
];
const { at: a7, ay: y7 } = xs(p7);

// ---- 4-8: boss — the skyscraper (stacked buttons and lifts up the tower) ----
const p8 = [
  flat(50), { type: 'hill', len: 40, height: 2.5, tag: 'h1' }, flat(24),
  gap(16, 'g1'), flat(20),
  lift(6, 'e1'), flat(16), gap(14, 'd1'), flat(20), down(6), flat(24),
  push(4, 'u1'), flat(16), push(4, 'u2'), flat(16),
  lift(5, 'e2'), flat(45),
  ...kick(3, 16, 'j1', 12), flat(16), down(5), flat(10), down(5), flat(24),
  flat(12, 'q1'), flat(20), flat(14, 'q2'), flat(24),
  ...kick(2.5, 12, 'j2', 10), flat(20),
  { type: 'loop', radius: 4, tag: 'o1' }, flat(30),
  gap(8, 'g3', 2), flat(36),
  gap(24, 'g4'), flat(20),
  gap(16, 'g5'), flat(14), gap(16, 'g6'), flat(24),
  push(4, 'u3'), flat(16), lift(5, 'e3'), flat(20), down(4.5), flat(10), down(4.5), flat(20),
  gap(18, 'd2'), flat(24),
  ...kick(3, 16, 'j3', 12), flat(60),
];
const { at: a8, ay: y8 } = xs(p8);

const RAW = [
  {
    id: '4-1', name: 'Το πρώτο εργοτάξιο',
    start: { x: 0, y: 0 }, killY: -20, surface: 'asphalt',
    pieces: p1,
    objects: [ferry(a1.g1, 12, y1.g1), draw(a1, 'd1', 12, 18), elev(a1, 'e1'), ferry(a1.g3, 14, y1.g3)],
    coins: [
      row(20, 24, 4, 1), row(a1.h1 + 6, 20, 3, 2.2),
      { x: a1.g1 + 6, h: 1.2 },
      row(a1.s1 + 14, 20, 4, 1),
      ...arc(a1.j1 + 2, 18, 5, 3),
      { x: a1.d1 + 6, h: 1.2 }, shaft(a1, 'e1', 3), row(a1.e1 + 8, 20, 3, 1.2),
      row(a1.b1, 30, 5, 1), { x: a1.g3 + 7, h: 1.2 },
      ...arc(a1.j2 + 4, 20, 5, 3.4),
      row(a1.h3, 40, 5, 1.2), row(a1.h3 + 50, 30, 4, 1.2),
    ],
    checkpoints: [a1.d1 - 24],
  },
  {
    id: '4-2', name: 'Σκαλωσιές',
    start: { x: 0, y: 0 }, killY: -25, surface: 'asphalt',
    pieces: p2,
    objects: [bridge(a2.g1, 14, 0.5), bridge(a2.g2, 20, 0.45), pist(a2, 'u1'), bridge(a2.g3, 24, 0.6), elev(a2, 'e1'), bridge(a2.g4, 18, 0.3)],
    coins: [
      row(20, 24, 4, 1),
      row(a2.g1 + 1, 12, 4, 1.2), ...over(a2.j1, 8, 8, 1.5),
      row(a2.g2 + 2, 16, 5, 1.2),
      shaft(a2, 'u1', 6), row(a2.u1 + 8, 20, 4, 1.2),
      row(a2.b1, 30, 5, 1.1),
      row(a2.g3 + 2, 20, 6, 1.2), row(a2.h1 + 2, 36, 5, 1.2),
      ...over(a2.j2, 10, 10, 2), shaft(a2, 'e1', 4),
      row(a2.g4 + 2, 14, 4, 1.2), row(a2.s3 + 2, 18, 4, 1.2),
      ...arc(a2.l1 + 4, 18, 4, 3),
    ],
    checkpoints: [a2.g3 - 20],
  },
  {
    id: '4-3', name: 'Ο γερανός',
    start: { x: 0, y: 0 }, killY: -25, surface: 'asphalt',
    pieces: p3,
    objects: [ferry(a3.g1, 16, y3.g1), ferry(a3.g2, 16, y3.g2, { phase: 0.5 }), elev(a3, 'e1'), G3.gate(a3.gt), ferry(a3.g3, 18, y3.g3, { phase: 0.25 }), ferry(a3.g4, 16, y3.g4), ferry(a3.g5, 16, y3.g5, { phase: 0.5 }), pist(a3, 'u1'), ferry(a3.g6, 20, y3.g6, { phase: 0.75 })],
    coins: [
      row(20, 24, 4, 1),
      { x: a3.g1 + 8, h: 1.2 }, { x: a3.g1 + 8, h: 4.5 }, { x: a3.g2 + 8, h: 1.2 },
      shaft(a3, 'e1', 3.5), row(a3.e1 + 8, 16, 3, 1.2),
      ...arc(a3.gt + 130, 40, 6, 5), row(a3.h1, 30, 4, 1.2),
      { x: a3.g3 + 9, h: 1.2 }, row(a3.s1, 16, 4, 1.2),
      { x: a3.g4 + 8, h: 1.2 }, { x: a3.g5 + 8, h: 1.2 }, { x: a3.g5 + 8, h: 4.5 },
      shaft(a3, 'u1', 6), ...over(a3.j2, 10, 14, 2.5), { x: a3.j2 + 16, h: 6 },
      { x: a3.g6 + 10, h: 1.2 }, row(a3.l1 + 2, 18, 4, 1.2), row(a3.l1 + 40, 30, 4, 1),
    ],
    checkpoints: [a3.g4 - 20],
  },
  {
    id: '4-4', name: 'Δοκάρια σε ισορροπία',
    start: { x: 0, y: 0 }, killY: -25, surface: 'asphalt',
    pieces: p4,
    objects: [{ type: 'seesaw', x: a4.q1 }, { type: 'seesaw', x: a4.q2, len: 12, height: 1.5 }, elev(a4, 'e1'), { type: 'seesaw', x: a4.q3 }, draw(a4, 'd1', 14, 20, { time: 1.2, open: 4 }), { type: 'seesaw', x: a4.q4 }, { type: 'seesaw', x: a4.q5 }, { type: 'seesaw', x: a4.q6, len: 14, height: 1.8 }, pist(a4, 'u1'), { type: 'seesaw', x: a4.q7, len: 12, height: 1.5 }],
    coins: [
      row(20, 24, 4, 1),
      { x: a4.q1 + 5, h: 3 }, row(a4.s1, 10, 3, 1.3),
      { x: a4.q2 + 6, h: 3.5 }, shaft(a4, 'e1', 3.5), { x: a4.q3 + 5, h: 3 },
      ...over(a4.j1, 8, 8, 1.5),
      { x: a4.d1 + 7, h: 1.2 }, { x: a4.q4 + 5, h: 3 }, { x: a4.q5 + 5, h: 3 },
      row(a4.b1, 30, 5, 1.1), row(a4.h1, 40, 5, 1.2),
      { x: a4.q6 + 7, h: 3.8 }, shaft(a4, 'u1', 6.5), { x: a4.q7 + 6, h: 3.5 },
      ...over(a4.j2, 10, 12, 2.5), { x: a4.j2 + 14, h: 6 }, row(a4.j2 + 40, 30, 4, 1),
    ],
    checkpoints: [a4.h1 - 20],
  },
  {
    id: '4-5', name: 'Ο μεγάλος σωλήνας',
    start: { x: 0, y: 0 }, killY: -25, surface: 'asphalt',
    pieces: p5,
    objects: [{ type: 'spring', x: a5.g1 - 6, speed: 10 }, pist(a5, 'u1'), { type: 'bridge', x: a5.g2, len: 14, delay: 0.4 }, draw(a5, 'd1', 14, 20, { time: 1.2, open: 4 }), elev(a5, 'e1'), { type: 'spring', x: a5.g3 - 6, speed: 10 }],
    coins: [
      row(20, 24, 4, 1), { x: a5.o1, h: 5.4 },
      ...arc(a5.g1 - 2, 14, 5, 5), shaft(a5, 'u1', 6.5),
      row(a5.h1, 30, 4, 1.2), { x: a5.o2, h: 6.4 },
      ...over(a5.j1, 8, 8, 1.5), { x: a5.g2 + 7, h: 1.2 },
      { x: a5.d1 + 7, h: 1.2 }, shaft(a5, 'e1', 4),
      row(a5.b1, 30, 5, 1.1), ...arc(a5.g3 - 2, 14, 5, 5.5),
      { x: a5.o3, h: 7.5 },
      ...over(a5.j2, 10, 12, 2.5), row(a5.j2 + 40, 30, 4, 1),
    ],
    checkpoints: [a5.o2 - 20],
  },
  {
    id: '4-6', name: 'Ώρα αιχμής',
    start: { x: 0, y: 0 }, killY: -30, surface: 'asphalt',
    pieces: p6,
    objects: [ferry(a6.g1, 14, y6.g1), pist(a6, 'u1'), elev(a6, 'e1'), ferry(a6.g2, 18, y6.g2, { phase: 0.4 }), ferry(a6.g3, 16, y6.g3), ferry(a6.g4, 16, y6.g4, { phase: 0.5 }), draw(a6, 'd1', 14, 20, { time: 1.2, open: 4 })],
    coins: [
      row(20, 24, 4, 1), row(a6.s1, 20, 5, 1.2),
      { x: a6.g1 + 7, h: 1.2 }, ...over(a6.j1, 10, 12, 2.5),
      shaft(a6, 'u1', 6.5), row(a6.h1, 40, 5, 1.2), shaft(a6, 'e1', 4.5),
      { x: a6.g2 + 9, h: 1.2 }, ...over(a6.j2, 10, 14, 3), { x: a6.j2 + 16, h: 6.5 },
      row(a6.b1, 36, 6, 1.1),
      { x: a6.g3 + 8, h: 1.2 }, { x: a6.g4 + 8, h: 1.2 }, { x: a6.g4 + 8, h: 4.5 },
      { x: a6.d1 + 7, h: 1.2 },
      ...over(a6.j3, 12, 16, 3), { x: a6.j3 + 18, h: 7 },
      row(a6.h3, 50, 6, 1.2),
    ],
    checkpoints: [a6.g2 - 10],
  },
  {
    id: '4-7', name: 'Νυχτερινή βάρδια',
    start: { x: 0, y: 0 }, killY: -30, surface: 'asphalt',
    pieces: p7,
    objects: [ferry(a7.g1, 16, y7.g1), { type: 'seesaw', x: a7.q1 }, { type: 'bridge', x: a7.g2, len: 20, delay: 0.45 }, elev(a7, 'e1'), G7.gate(a7.gt), pist(a7, 'u1'), { type: 'seesaw', x: a7.q2 }, draw(a7, 'd1', 14, 20, { time: 1.2, open: 3.5 }), { type: 'bridge', x: a7.g5, len: 16, delay: 0.35 }],
    coins: [
      row(20, 24, 4, 1), { x: a7.g1 + 8, h: 1.2 }, { x: a7.q1 + 5, h: 3 },
      row(a7.g2 + 2, 16, 5, 1.2), shaft(a7, 'e1', 4.5),
      ...arc(a7.gt + 130, 40, 6, 5),
      shaft(a7, 'u1', 6.5), { x: a7.q2 + 5, h: 3 }, { x: a7.d1 + 7, h: 1.2 },
      ...over(a7.j1, 10, 12, 2.5),
      row(a7.b1, 36, 6, 1.1), { x: a7.g5 + 8, h: 1.2 },
      ...over(a7.j2, 10, 15, 3), { x: a7.j2 + 17, h: 6.5 },
      row(a7.h1, 40, 5, 1.2),
    ],
    checkpoints: [a7.gt - 30],
  },
  {
    id: '4-8', name: 'Ο ουρανοξύστης',
    start: { x: 0, y: 0 }, killY: -35, surface: 'asphalt',
    pieces: p8,
    objects: [ferry(a8.g1, 16, y8.g1), elev(a8, 'e1'), draw(a8, 'd1', 14, 10, { time: 1.2, open: 5 }), pist(a8, 'u1'), pist(a8, 'u2'), elev(a8, 'e2'), { type: 'seesaw', x: a8.q1 }, { type: 'seesaw', x: a8.q2, len: 14, height: 1.8 }, { type: 'spring', x: a8.g3 - 6, speed: 10 }, { type: 'bridge', x: a8.g4, len: 24, delay: 0.6 }, ferry(a8.g5, 16, y8.g5), ferry(a8.g6, 16, y8.g6, { phase: 0.5 }), pist(a8, 'u3'), elev(a8, 'e3'), draw(a8, 'd2', 18, 20, { time: 1.2, open: 4 })],
    coins: [
      row(20, 24, 4, 1),
      { x: a8.g1 + 8, h: 1.2 }, { x: a8.g1 + 8, h: 4.5 },
      shaft(a8, 'e1', 5), { x: a8.d1 + 7, h: 1.2 },
      shaft(a8, 'u1', 6.5), shaft(a8, 'u2', 6.5), shaft(a8, 'e2', 5),
      ...over(a8.j1, 12, 16, 3), { x: a8.j1 + 18, h: 7.5 },
      { x: a8.q1 + 5, h: 3 }, { x: a8.q2 + 7, h: 3.8 },
      ...over(a8.j2, 10, 12, 2.5), { x: a8.o1, h: 5.7 },
      ...arc(a8.g3 - 2, 14, 5, 5),
      { x: a8.g5 + 8, h: 1.2 }, { x: a8.g6 + 8, h: 1.2 }, { x: a8.g6 + 8, h: 4.5 },
      shaft(a8, 'u3', 6.5), shaft(a8, 'e3', 5),
      { x: a8.d2 + 9, h: 1.2 },
      ...over(a8.j3, 12, 16, 3), { x: a8.j3 + 18, h: 7.5 },
    ],
    checkpoints: [a8.g4 - 20, a8.j2 - 52],
  },
];

// Big climbs that need an upgrade (levels/gates.js), inserted before each level's final straight:
// level id → [need, level, surface?].
const CLIMBS = {
  '4-2': ['grip', 3, 'oil'],
  '4-5': ['grip', 4, 'oil'],
  '4-8': ['grip', 4, 'oil'],
};
// Cliffs that need the suspension upgrade: level.
const CLIFFS = {
  '4-4': 3,
  '4-6': 4,
};
// Rope bridges (levels/gates.js withRope): level id → [x, length].
const ROPES = {
  '4-3': [197, 32],
  '4-6': [759.5, 30],
  '4-7': [597, 38],
};
// Bridges that are down only while their plate is pressed, and springs in front of walls: level id → [x, …].
const HOLDS = {
  '4-1': [137],
  '4-4': [143],
  '4-8': [642],
};
const SPRINGS = {
  '4-2': [228],
  '4-6': [112],
};
export const WORLD4 = RAW.map(l => withExtras(l, { climbs: CLIMBS, cliffs: CLIFFS, ropes: ROPES, holds: HOLDS, springs: SPRINGS }));
