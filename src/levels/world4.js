// World 4: City / construction site («Πόλη»). Format: see world1.js; objects: src/game/objects.js.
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
// ---- 4-1 ----
const p1 = [
  flat(50), { type: 'hill', len: 30, height: 1.5, tag: 'h1' }, flat(30),
  gap(12, 'g1'), flat(40),
  { type: 'steps', len: 12, rise: 1.2, count: 8, tag: 's1' }, flat(30),
  ...kick(1.2, 6, 'j1'), flat(40),
  gap(14, 'g2'), flat(40),
  { type: 'bumps', len: 30, height: 0.25, count: 8, tag: 'b1' }, flat(30),
  { type: 'hill', len: 40, height: 2.5, tag: 'h2' }, flat(30),
  gap(14, 'g3'), flat(40),
  ...kick(1.5, 8, 'j2'), flat(40),
  { type: 'hill', len: 40, height: 3, tag: 'h3' }, flat(60),
];
const { at: a1, ay: y1 } = xs(p1);

// ---- 4-2: crumbling scaffolding bridges ----
const p2 = [
  flat(50), { type: 'steps', len: 12, rise: 1.8, count: 9, tag: 's1' },
  flat(30, 'f1', 'metal'), gap(14, 'g1'), flat(30, 'f2', 'wood'),
  ...kick(1.5, 8, 'j1'), flat(30),
  gap(20, 'g2'), flat(30, 'f3', 'wood'),
  { type: 'steps', len: 16, rise: -2.4, count: 12, tag: 's2' }, flat(30),
  { type: 'bumps', len: 30, height: 0.3, count: 8, tag: 'b1' }, flat(20),
  gap(24, 'g3'), flat(30, 'f4', 'wood'),
  { type: 'hill', len: 40, height: 3, tag: 'h1' }, flat(20),
  ...kick(2, 10, 'j2', 10), flat(30),
  gap(18, 'g4'), flat(30, 'f5', 'metal'),
  { type: 'steps', len: 20, rise: 3, count: 15, tag: 's3' }, flat(20),
  { type: 'landing', len: 24, drop: 3, tag: 'l1' }, flat(70),
];
const { at: a2 } = xs(p2);
const bridge = (x, len, delay) => ({ type: 'bridge', x, len, delay });

// ---- 4-3: the crane (ferries in a row) ----
const p3 = [
  flat(50), gap(16, 'g1'), flat(30), gap(16, 'g2'), flat(30),
  ...kick(2, 12, 'j1', 10), flat(30),
  { type: 'hill', len: 30, height: 2, tag: 'h1' }, flat(20),
  gap(18, 'g3'), flat(20),
  { type: 'steps', len: 16, rise: 2.4, count: 12, tag: 's1' }, flat(30),
  gap(16, 'g4', 0), flat(14), gap(16, 'g5'), flat(30),
  { type: 'bumps', len: 30, height: 0.35, count: 9, tag: 'b1' }, flat(30),
  ...kick(2.5, 14, 'j2', 10), flat(30),
  { type: 'hill', len: 40, height: 3, tag: 'h2' }, flat(20),
  gap(20, 'g6'), flat(30),
  { type: 'landing', len: 20, drop: 2.4, tag: 'l1' }, flat(70),
];
const { at: a3, ay: y3 } = xs(p3);

// ---- 4-4: seesaws ----
const p4 = [
  flat(60), flat(10, 'q1'), flat(40),
  { type: 'steps', len: 10, rise: 1.5, count: 8, tag: 's1' }, flat(20),
  flat(12, 'q2'), flat(40),
  ...kick(1.5, 8, 'j1'), flat(40),
  flat(10, 'q3'), flat(20), flat(10, 'q4'), flat(40),
  { type: 'bumps', len: 30, height: 0.3, count: 8, tag: 'b1' }, flat(30),
  { type: 'hill', len: 40, height: 3, tag: 'h1' }, flat(30),
  flat(14, 'q5'), flat(40),
  { type: 'steps', len: 20, rise: -2.4, count: 16, tag: 's2' }, flat(30),
  flat(10, 'q6'), flat(20), flat(12, 'q7'), flat(50),
  ...kick(2.5, 12, 'j2', 10), flat(70),
];
const { at: a4 } = xs(p4);

// ---- 4-5: the big pipe (loops and springs) ----
const p5 = [
  flat(50), { type: 'loop', radius: 3.5, tag: 'o1' }, flat(40),
  gap(8, 'g1', 2), flat(44),
  { type: 'hill', len: 30, height: 2, tag: 'h1' }, flat(30),
  { type: 'loop', radius: 4, tag: 'o2' }, flat(40),
  ...kick(1.5, 8, 'j1'), flat(30),
  gap(14, 'g2'), flat(30),
  { type: 'bumps', len: 30, height: 0.3, count: 8, tag: 'b1' }, flat(30),
  gap(8, 'g3', 2), flat(44),
  { type: 'steps', len: 16, rise: 2.4, count: 12, tag: 's1' }, flat(20),
  { type: 'landing', len: 24, drop: 2.4 }, flat(30),
  { type: 'loop', radius: 4.5, tag: 'o3' }, flat(50),
  ...kick(2.5, 12, 'j2', 10), flat(70),
];
const { at: a5 } = xs(p5);

// ---- 4-6: rush hour (kerbs, jumps, ferries) ----
const p6 = [
  flat(50), { type: 'steps', len: 20, rise: 2.4, count: 16, tag: 's1' }, flat(20),
  gap(14, 'g1'), flat(30),
  ...kick(2.5, 12, 'j1', 10), flat(30),
  { type: 'steps', len: 24, rise: -2.4, count: 16, tag: 's2' }, flat(20),
  { type: 'hill', len: 40, height: 3.5, tag: 'h1' }, flat(10),
  { type: 'hill', len: 30, height: 2.5, tag: 'h2' }, flat(30),
  gap(18, 'g2'), flat(30),
  ...kick(3, 14, 'j2', 10), flat(30),
  { type: 'bumps', len: 36, height: 0.4, count: 10, tag: 'b1' }, flat(30),
  gap(16, 'g3'), flat(14), gap(16, 'g4'), flat(30),
  ...kick(3, 16, 'j3', 12), flat(30),
  { type: 'hill', len: 50, height: 4, tag: 'h3' }, flat(70),
];
const { at: a6, ay: y6 } = xs(p6);

// ---- 4-7: night shift (everything) ----
const p7 = [
  flat(50), gap(16, 'g1'), flat(20),
  flat(12, 'q1'), flat(30),
  gap(20, 'g2'), flat(30, undefined, 'wood'),
  { type: 'loop', radius: 4, tag: 'o1' }, flat(30),
  gap(8, 'g3', 2), flat(40),
  ...kick(2.5, 12, 'j1', 10), flat(30),
  flat(10, 'q2'), flat(30), flat(10, 'q3'), flat(30),
  { type: 'steps', len: 20, rise: 3, count: 15, tag: 's1' }, flat(20),
  gap(18, 'g4'), flat(30),
  { type: 'landing', len: 24, drop: 3, tag: 'l1' }, flat(20),
  { type: 'bumps', len: 36, height: 0.4, count: 10, tag: 'b1' }, flat(30),
  gap(16, 'g5'), flat(30),
  ...kick(3, 15, 'j2', 10), flat(30),
  { type: 'hill', len: 40, height: 3, tag: 'h1' }, flat(70),
];
const { at: a7, ay: y7 } = xs(p7);

// ---- 4-8: boss — the skyscraper ----
const p8 = [
  flat(50), { type: 'hill', len: 40, height: 2.5, tag: 'h1' }, flat(30),
  gap(16, 'g1'), flat(30),
  { type: 'steps', len: 20, rise: 2.4, count: 16, tag: 's1' }, flat(20),
  gap(20, 'g2'), flat(30),
  { type: 'landing', len: 24, drop: 2.4 }, flat(30),
  flat(12, 'q1'), flat(30), flat(14, 'q2'), flat(40),
  ...kick(2.5, 12, 'j1', 10), flat(30),
  { type: 'loop', radius: 4, tag: 'o1' }, flat(40),
  gap(8, 'g3', 2), flat(44),
  { type: 'bumps', len: 36, height: 0.3, count: 8, tag: 'b1' }, flat(30),
  gap(24, 'g4'), flat(30),
  gap(16, 'g5'), flat(14), gap(16, 'g6'), flat(40),
  { type: 'steps', len: 24, rise: 2.4, count: 16, tag: 's2' }, flat(20),
  { type: 'loop', radius: 4.5, tag: 'o2' }, flat(40),
  ...kick(3, 16, 'j2', 12), flat(30),
  gap(18, 'g7'), flat(30),
  { type: 'hill', len: 50, height: 4, tag: 'h2' }, flat(30),
  { type: 'steps', len: 30, rise: 4.5, count: 24, tag: 's3' }, flat(30),
  gap(8, 'g8', 2), flat(50),
  ...kick(3, 16, 'j3', 12), flat(70),
];
const { at: a8, ay: y8 } = xs(p8);

export const WORLD4 = [
  {
    id: '4-1', name: 'Το πρώτο εργοτάξιο',
    start: { x: 0, y: 0 }, killY: -20, targetTime: 49, surface: 'asphalt',
    pieces: p1,
    objects: [ferry(a1.g1, 12, y1.g1), ferry(a1.g2, 14, y1.g2), ferry(a1.g3, 14, y1.g3)],
    coins: [
      row(20, 24, 4, 1), row(a1.h1 + 6, 20, 3, 2.2),
      { x: a1.g1 + 6, h: 1.2 },
      row(a1.s1 + 14, 20, 4, 1),
      ...arc(a1.j1 + 2, 18, 5, 3),
      { x: a1.g2 + 7, h: 1.2 },
      row(a1.b1, 30, 5, 1), row(a1.h2 - 4, 40, 5, 1.2),
      { x: a1.g3 + 7, h: 1.2 },
      ...arc(a1.j2 + 4, 20, 5, 3.4),
      row(a1.h3, 40, 5, 1.2), row(a1.h3 + 50, 30, 4, 1.2),
    ],
    checkpoints: [a1.g2 - 18],
  },
  {
    id: '4-2', name: 'Σκαλωσιές',
    start: { x: 0, y: 0 }, killY: -25, targetTime: 65, surface: 'asphalt',
    pieces: p2,
    objects: [bridge(a2.g1, 14, 0.5), bridge(a2.g2, 20, 0.45), bridge(a2.g3, 24, 0.6), bridge(a2.g4, 18, 0.3)],
    coins: [
      row(20, 24, 4, 1),
      row(a2.g1 + 1, 12, 4, 1.2), ...over(a2.j1, 8, 8, 1.5),
      row(a2.g2 + 2, 16, 5, 1.2),
      row(a2.b1, 30, 5, 1.1),
      row(a2.g3 + 2, 20, 6, 1.2), row(a2.h1 + 2, 36, 5, 1.2),
      ...over(a2.j2, 10, 10, 2), { x: a2.j2 + 14, h: 5.5 },
      row(a2.g4 + 2, 14, 4, 1.2), row(a2.s3 + 2, 18, 4, 1.2),
      ...arc(a2.l1 + 4, 18, 4, 3),
    ],
    checkpoints: [a2.g3 - 20],
  },
  {
    id: '4-3', name: 'Ο γερανός',
    start: { x: 0, y: 0 }, killY: -25, targetTime: 61, surface: 'asphalt',
    pieces: p3,
    objects: [ferry(a3.g1, 16, y3.g1), ferry(a3.g2, 16, y3.g2, { phase: 0.5 }), ferry(a3.g3, 18, y3.g3, { phase: 0.25 }), ferry(a3.g4, 16, y3.g4), ferry(a3.g5, 16, y3.g5, { phase: 0.5 }), ferry(a3.g6, 20, y3.g6, { phase: 0.75 })],
    coins: [
      row(20, 24, 4, 1),
      { x: a3.g1 + 8, h: 1.2 }, { x: a3.g1 + 8, h: 4.5 }, { x: a3.g2 + 8, h: 1.2 },
      ...over(a3.j1, 10, 12, 2), row(a3.h1, 30, 4, 1.2),
      { x: a3.g3 + 9, h: 1.2 }, row(a3.s1, 16, 4, 1.2),
      { x: a3.g4 + 8, h: 1.2 }, { x: a3.g5 + 8, h: 1.2 }, { x: a3.g5 + 8, h: 4.5 },
      row(a3.b1, 30, 5, 1.1), ...over(a3.j2, 10, 14, 2.5), { x: a3.j2 + 16, h: 6 },
      row(a3.h2, 40, 5, 1.2), { x: a3.g6 + 10, h: 1.2 }, row(a3.l1 + 2, 18, 4, 1.2), row(a3.l1 + 40, 30, 4, 1),
    ],
    checkpoints: [a3.g4 - 20],
  },
  {
    id: '4-4', name: 'Δοκάρια σε ισορροπία',
    start: { x: 0, y: 0 }, killY: -25, targetTime: 62, surface: 'asphalt',
    pieces: p4,
    objects: [{ type: 'seesaw', x: a4.q1 }, { type: 'seesaw', x: a4.q2, len: 12, height: 1.5 }, { type: 'seesaw', x: a4.q3 }, { type: 'seesaw', x: a4.q4 }, { type: 'seesaw', x: a4.q5, len: 14, height: 1.8 }, { type: 'seesaw', x: a4.q6 }, { type: 'seesaw', x: a4.q7, len: 12, height: 1.5 }],
    coins: [
      row(20, 24, 4, 1),
      { x: a4.q1 + 5, h: 3 }, row(a4.s1, 10, 3, 1.3),
      { x: a4.q2 + 6, h: 3.5 }, ...over(a4.j1, 8, 8, 1.5),
      { x: a4.q3 + 5, h: 3 }, { x: a4.q4 + 5, h: 3 },
      row(a4.b1, 30, 5, 1.1), row(a4.h1, 40, 5, 1.2),
      { x: a4.q5 + 7, h: 3.8 }, row(a4.s2, 20, 4, 1.2),
      { x: a4.q6 + 5, h: 3 }, { x: a4.q7 + 6, h: 3.5 },
      ...over(a4.j2, 10, 12, 2.5), { x: a4.j2 + 14, h: 6 }, row(a4.j2 + 40, 30, 4, 1),
    ],
    checkpoints: [a4.h1 - 20],
  },
  {
    id: '4-5', name: 'Ο μεγάλος σωλήνας',
    start: { x: 0, y: 0 }, killY: -25, targetTime: 63, surface: 'asphalt',
    pieces: p5,
    objects: [{ type: 'spring', x: a5.g1 - 6, speed: 10 }, { type: 'bridge', x: a5.g2, len: 14, delay: 0.4 }, { type: 'spring', x: a5.g3 - 6, speed: 10 }],
    coins: [
      row(20, 24, 4, 1), { x: a5.o1, h: 5.4 },
      row(a5.o1 + 10, 24, 4, 1), ...arc(a5.g1 - 2, 14, 5, 5),
      row(a5.h1, 30, 4, 1.2), { x: a5.o2, h: 6.4 },
      ...over(a5.j1, 8, 8, 1.5), { x: a5.g2 + 7, h: 1.2 },
      row(a5.b1, 30, 5, 1.1), ...arc(a5.g3 - 2, 14, 5, 5.5),
      row(a5.s1, 16, 4, 1.2), { x: a5.o3, h: 7.5 },
      ...over(a5.j2, 10, 12, 2.5), row(a5.j2 + 40, 30, 4, 1),
    ],
    checkpoints: [a5.o2 - 20],
  },
  {
    id: '4-6', name: 'Ώρα αιχμής',
    start: { x: 0, y: 0 }, killY: -30, targetTime: 66, surface: 'asphalt',
    pieces: p6,
    objects: [ferry(a6.g1, 14, y6.g1), ferry(a6.g2, 18, y6.g2, { phase: 0.4 }), ferry(a6.g3, 16, y6.g3), ferry(a6.g4, 16, y6.g4, { phase: 0.5 })],
    coins: [
      row(20, 24, 4, 1), row(a6.s1, 20, 5, 1.2),
      { x: a6.g1 + 7, h: 1.2 }, ...over(a6.j1, 10, 12, 2.5),
      row(a6.s2, 24, 5, 1.2), row(a6.h1, 40, 5, 1.2),
      { x: a6.g2 + 9, h: 1.2 }, ...over(a6.j2, 10, 14, 3), { x: a6.j2 + 16, h: 6.5 },
      row(a6.b1, 36, 6, 1.1),
      { x: a6.g3 + 8, h: 1.2 }, { x: a6.g4 + 8, h: 1.2 }, { x: a6.g4 + 8, h: 4.5 },
      ...over(a6.j3, 12, 16, 3), { x: a6.j3 + 18, h: 7 },
      row(a6.h3, 50, 6, 1.2),
    ],
    checkpoints: [a6.j2 - 20],
  },
  {
    id: '4-7', name: 'Νυχτερινή βάρδια',
    start: { x: 0, y: 0 }, killY: -30, targetTime: 74, surface: 'asphalt',
    pieces: p7,
    objects: [ferry(a7.g1, 16, y7.g1), { type: 'seesaw', x: a7.q1 }, { type: 'bridge', x: a7.g2, len: 20, delay: 0.45 }, { type: 'spring', x: a7.g3 - 6, speed: 10 }, { type: 'seesaw', x: a7.q2 }, { type: 'seesaw', x: a7.q3 }, ferry(a7.g4, 18, y7.g4, { phase: 0.3 }), { type: 'bridge', x: a7.g5, len: 16, delay: 0.35 }],
    coins: [
      row(20, 24, 4, 1), { x: a7.g1 + 8, h: 1.2 }, { x: a7.q1 + 5, h: 3 },
      row(a7.g2 + 2, 16, 5, 1.2), { x: a7.o1, h: 5.7 },
      ...arc(a7.g3 - 2, 14, 5, 5), ...over(a7.j1, 10, 12, 2.5),
      { x: a7.q2 + 7, h: 3.8 }, { x: a7.q3 + 5, h: 3 },
      row(a7.s1, 20, 5, 1.2), row(a7.g4 + 2, 14, 4, 1.2), ...arc(a7.l1 + 4, 20, 4, 3.5),
      row(a7.b1, 36, 6, 1.1), { x: a7.g5 + 8, h: 1.2 },
      ...over(a7.j2, 10, 15, 3), { x: a7.j2 + 17, h: 6.5 },
      row(a7.h1, 40, 5, 1.2),
    ],
    checkpoints: [a7.s1 - 20],
  },
  {
    id: '4-8', name: 'Ο ουρανοξύστης',
    start: { x: 0, y: 0 }, killY: -35, targetTime: 115, surface: 'asphalt',
    pieces: p8,
    objects: [ferry(a8.g1, 16, y8.g1), ferry(a8.g2, 20, y8.g2, { phase: 0.5 }), { type: 'seesaw', x: a8.q1 }, { type: 'seesaw', x: a8.q2, len: 14, height: 1.8 }, { type: 'spring', x: a8.g3 - 6, speed: 10 }, { type: 'bridge', x: a8.g4, len: 24, delay: 0.6 }, ferry(a8.g5, 16, y8.g5), ferry(a8.g6, 16, y8.g6, { phase: 0.5 }), { type: 'bridge', x: a8.g7, len: 18, delay: 0.3 }, { type: 'spring', x: a8.g8 - 6, speed: 10 }],
    coins: [
      row(20, 24, 4, 1),
      { x: a8.g1 + 8, h: 1.2 }, { x: a8.g1 + 8, h: 4.5 }, row(a8.s1, 20, 5, 1.2),
      { x: a8.g2 + 10, h: 1.2 },
      { x: a8.q1 + 5, h: 3 }, { x: a8.q2 + 7, h: 3.8 },
      ...over(a8.j1, 10, 12, 2.5), { x: a8.o1, h: 5.7 },
      ...arc(a8.g3 - 2, 14, 5, 5), row(a8.b1, 36, 6, 1.1),
      { x: a8.g5 + 8, h: 1.2 }, { x: a8.g6 + 8, h: 1.2 }, { x: a8.g6 + 8, h: 4.5 },
      { x: a8.o2, h: 6.5 },
      ...over(a8.j2, 12, 16, 3), { x: a8.j2 + 18, h: 7 },
     
      ...arc(a8.g8 - 2, 14, 5, 5.5), ...over(a8.j3, 12, 16, 3), { x: a8.j3 + 18, h: 7.5 },
    ],
    checkpoints: [a8.g4 - 20, a8.s2 - 20, a8.j3 - 20],
  },
];
