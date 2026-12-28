// World 5: Moon («Φεγγάρι»). Low gravity (3.24 = 2 x the real moon), regolith, metal bases.
// Same level format as world1.js; objects: src/game/objects.js.

import { jumpGate, withExtras } from './gates.js';

// Small helper: collects pieces, remembers named x positions (for coins / objects / checkpoints).
function track() {
  const pieces = [], m = {};
  let x = 0, y = 0;
  const t = {
    m, pieces,
    get x() { return x; },
    mark(n) { m[n] = x; m[n + 'Y'] = y; return t; },
    add(p) {
      pieces.push(p); x += p.len ?? (p.type === 'loop' ? 4 : 0);
      y += p.type === 'landing' ? -p.drop : (p.type === 'gap' || p.type === 'slope' || p.type === 'kicker' || p.type === 'steps') ? (p.rise ?? 0) : 0;
      return t;
    },
  };
  // gate(g, name): adds the pieces of a jumpGate and marks its start (the gate sign goes there).
  t.gate = (g, n) => { t.mark(n); g.pieces.forEach(p => t.add(p)); return t; };
  for (const type of ['flat', 'slope', 'hill', 'kicker', 'landing', 'bumps', 'gap', 'lava', 'steps', 'loop'])
    t[type] = (len, o = {}) => t.add(type === 'loop' ? { type, radius: len, ...o } : { type, len, ...o });
  return t;
}

const MOON = { start: { x: 0, y: 0 }, gravity: 3.24, surface: 'regolith' };

// ---------- 5-1: first elevator, lava jumps ----------
function l1() {
  const t = track();
  t.flat(50).mark('c1').hill(40, { height: -2 }).flat(30).hill(50, { height: -3 }).flat(20)
    .mark('e1').gap(6, { rise: 4 }).flat(40).bumps(30, { height: 0.4, count: 6 }).flat(20)
    .mark('k1').kicker(8, { rise: 1.2 }).lava(20).landing(30, { drop: 1.2 }).flat(30)
    .mark('c3').hill(70, { height: -4 }).flat(20)
    .mark('k2').kicker(8, { rise: 1.5 }).lava(26).landing(30, { drop: 1.5 }).flat(30)
    .hill(40, { height: 3 }).flat(20).hill(60, { height: -4 }).flat(30)
    .mark('k3').kicker(8, { rise: 1.5 }).lava(30).landing(30, { drop: 1.5 }).flat(60);
  const m = t.m;
  return {
    ...MOON, id: '5-1', name: 'Πρώτο βήμα', killY: -25, pieces: t.pieces,
    objects: [{ type: 'elevator', x: m.e1, w: 6 }],
    coins: [
      { row: { x: 20, len: 24, count: 4, h: 1 } },
      { row: { x: m.c1 + 10, len: 20, count: 4, h: 4 } },
      { x: m.e1 + 3, h: 8 },
      { row: { x: m.e1 + 20, len: 40, count: 4, h: 1 } },
      { row: { x: m.k1 + 8, len: 24, count: 4, h: 4 } },
      { row: { x: m.c3 + 15, len: 40, count: 5, h: 6 } },
      { row: { x: m.k2 + 10, len: 30, count: 5, h: 5 } },
      { row: { x: m.k3 + 10, len: 34, count: 5, h: 5 } },
    ],
    checkpoints: [m.c3 - 20],
  };
}

// ---------- 5-2: craters, a launch button and a drawbridge ----------
function l2() {
  const t = track();
  t.flat(40).mark('a').hill(60, { height: -4 }).flat(20)
    .mark('k1').kicker(10, { rise: 2 }).lava(36).landing(36, { drop: 2 }).flat(20)
    .mark('bt').flat(30).mark('d1').gap(14).flat(30)
    .mark('c').hill(50, { height: -3 }).hill(50, { height: 3 }).flat(10)
    .mark('p1').gap(6.5, { rise: 4 }).flat(60)
    .mark('k2').kicker(10, { rise: 2.4 }).lava(44).landing(40, { drop: 2.4 }).flat(20)
    .mark('d').bumps(40, { height: 0.5, count: 8 }).hill(60, { height: -5 }).flat(20)
    .mark('k3').kicker(10, { rise: 2 }).lava(30).landing(30, { drop: 2 }).flat(10)
    .mark('k4').kicker(10, { rise: 2.4 }).lava(40).landing(40, { drop: 2.4 }).flat(60);
  const m = t.m;
  return {
    ...MOON, id: '5-2', name: 'Κρατήρες', killY: -30, pieces: t.pieces,
    objects: [
      { type: 'drawbridge', x: m.d1, len: 14, button: m.bt + 5 },
      { type: 'piston', x: m.p1, speed: 8 },
    ],
    coins: [
      { row: { x: m.a + 5, len: 40, count: 5, h: 3 } },
      { row: { x: m.k1 + 14, len: 36, count: 5, h: 5 } },
      { x: m.d1 + 7, h: 1.2 },
      { row: { x: m.c + 20, len: 80, count: 5, h: 4 } },
      { x: m.p1 + 3, h: 7 },
      { row: { x: m.k2 + 14, len: 40, count: 5, h: 6 } },
      { row: { x: m.d + 40, len: 70, count: 5, h: 6 } },
      { row: { x: m.k3 + 14, len: 30, count: 4, h: 4 } },
      { row: { x: m.k4 + 14, len: 40, count: 5, h: 7 } },
    ],
    checkpoints: [m.k2 - 45],
  };
}

// ---------- 5-3: springs, an elevator and the first engine gate ----------
function l3() {
  const t = track();
  const g = jumpGate(4, { gravity: 3.24 });
  t.flat(50).mark('s1').flat(20).gap(8, { rise: 4 }).mark('e1').flat(60)
    .hill(50, { height: -3 }).flat(10).mark('el').gap(6, { rise: 5 }).flat(30)
    .mark('k0').kicker(10, { rise: 2 }).lava(34).landing(36, { drop: 2 }).flat(20)
    .mark('s3').flat(20).gap(8, { rise: 5 }).mark('e3').flat(40)
    .hill(60, { height: -4 }).flat(30).gate(g, 'g').flat(40);
  const m = t.m;
  return {
    ...MOON, id: '5-3', name: 'Ελατήρια', killY: -30, pieces: t.pieces,
    objects: [
      { type: 'spring', x: m.s1 + 10, speed: 6 },
      { type: 'elevator', x: m.el, w: 6 },
      { type: 'spring', x: m.s3 + 10, speed: 7.5 },
      g.gate(m.g),
    ],
    coins: [
      { x: m.e1 - 14, h: 5 }, { x: m.e1 - 4, h: 7 }, { x: m.e1 + 8, h: 5 },
      { x: m.el + 3, h: 8 },
      { row: { x: m.k0 + 14, len: 30, count: 4, h: 5 } },
      { x: m.e3 - 12, h: 7 }, { x: m.e3, h: 8 },
      { row: { x: m.e3 + 20, len: 60, count: 5, h: 1 } },
      { row: { x: m.g + 142, len: 60, count: 5, h: 6 } },
      { row: { x: 15, len: 24, count: 3, h: 1 } },
    ],
    checkpoints: [m.s3 - 20],
  };
}

// ---------- 5-4: loops and launch buttons ----------
function l4() {
  const t = track();
  t.flat(50).mark('l1').loop(6).flat(50).mark('p1').gap(6.5, { rise: 4 }).flat(30)
    .hill(50, { height: -4 }).flat(10)
    .mark('l2').loop(8).flat(50).mark('k1').kicker(10, { rise: 2 }).lava(34).landing(36, { drop: 2 }).flat(30)
    .mark('l3').loop(10).flat(30).mark('l4').loop(6).flat(40).mark('p2').gap(6.5, { rise: 4 }).flat(30)
    .hill(60, { height: -5 }).flat(20).mark('l5').loop(12).flat(50)
    .mark('k2').kicker(10, { rise: 2.4 }).lava(40).landing(40, { drop: 2.4 }).flat(20)
    .mark('l6').loop(8).flat(20).mark('l7').loop(10).flat(80);
  const m = t.m;
  const lc = (k, r) => ({ x: m[k] + 0.87 * (r - 1), h: r - 0.5 * (r - 1) });
  return {
    ...MOON, id: '5-4', name: 'Σεληνιακοί βρόχοι', killY: -30, pieces: t.pieces,
    objects: [{ type: 'piston', x: m.p1, speed: 8 }, { type: 'piston', x: m.p2, speed: 8 }],
    coins: [
      { row: { x: 20, len: 24, count: 4, h: 1 } },
      lc('l1', 6), lc('l2', 8), lc('l3', 10), lc('l4', 6), lc('l5', 12), lc('l6', 8), lc('l7', 10),
      { x: m.p1 + 3, h: 7 }, { x: m.p2 + 3, h: 7 },
      { row: { x: m.l1 + 20, len: 40, count: 4, h: 5 } },
      { row: { x: m.k1 + 14, len: 36, count: 5, h: 5 } },
      { row: { x: m.l4 + 20, len: 80, count: 5, h: 5 } },
      { row: { x: m.k2 + 14, len: 40, count: 5, h: 6 } },
    ],
    checkpoints: [m.l3 - 20],
  };
}

// ---------- 5-5: crumbling bridges, a timed drawbridge and an engine gate ----------
function l5() {
  const t = track();
  const g = jumpGate(4, { gravity: 3.24 });
  t.flat(50).mark('b1').gap(16).flat(30).mark('b2').gap(24).flat(30)
    .hill(50, { height: -4 }).flat(20).mark('bt').flat(30).mark('d1').gap(18).flat(30)
    .mark('k1').kicker(10, { rise: 2 }).lava(36).landing(36, { drop: 2 }).flat(20)
    .mark('b4').gap(20).flat(10).mark('b5').gap(20).flat(10).mark('b6').gap(20).flat(30)
    .hill(50, { height: -5 }).flat(20).gate(g, 'g').flat(40);
  const m = t.m;
  const over = (k, len, h = 1.2) => ({ x: m[k] + len / 2, h });
  return {
    ...MOON, id: '5-5', name: 'Γέφυρες που σπάνε', killY: -30, pieces: t.pieces,
    objects: [
      { type: 'bridge', x: m.b1, len: 16, delay: 0.5 },
      { type: 'bridge', x: m.b2, len: 24, delay: 0.5 },
      { type: 'drawbridge', x: m.d1, len: 18, button: m.bt + 5, time: 1.2, open: 5 },
      { type: 'bridge', x: m.b4, len: 20, delay: 0.4 },
      { type: 'bridge', x: m.b5, len: 20, delay: 0.4 },
      { type: 'bridge', x: m.b6, len: 20, delay: 0.4 },
      g.gate(m.g),
    ],
    coins: [
      over('b1', 16), over('b2', 24), over('d1', 18), over('b4', 20), over('b5', 20), over('b6', 20),
      { row: { x: m.k1 + 14, len: 36, count: 5, h: 5 } },
      { row: { x: m.g + 142, len: 60, count: 5, h: 7 } },
      { row: { x: 20, len: 24, count: 4, h: 1 } },
      { row: { x: m.b2 + 40, len: 50, count: 4, h: 5 } },
    ],
    checkpoints: [m.b4 - 20],
  };
}

// ---------- 5-6: the station (metal, elevators, platforms, boosts, seesaws) ----------
function l6() {
  const M = { surface: 'metal' };
  const t = track();
  t.flat(50, M).mark('p1').gap(12).flat(50, M).mark('el1').gap(7, { rise: 6 }).flat(40, M)
    .mark('s1').flat(50, M).mark('p2').gap(20, { rise: 1 }).flat(40, M)
    .mark('b1').flat(30, M).kicker(8, { rise: 1.5, ...M }).lava(60).landing(40, { drop: 1.5, ...M }).flat(20, M)
    .mark('pi').gap(6.5, { rise: 4 }).flat(30, M)
    .mark('p3').gap(14).flat(50, M).mark('p4').gap(24, { rise: 2 }).flat(40, M)
    .mark('el2').gap(7, { rise: 8 }).flat(40, M)
    .mark('s3').flat(50, M)
    .mark('b2').flat(30, M).kicker(10, { rise: 2, ...M }).lava(52).landing(40, { drop: 2, ...M }).flat(20, M)
    .mark('p5').gap(16).flat(70, M).mark('p6').gap(30, { rise: 3 }).flat(80, M);
  const m = t.m;
  return {
    ...MOON, id: '5-6', name: 'Σταθμός Άλφα', killY: -30, pieces: t.pieces,
    objects: [
      { type: 'platform', x: m.p1 - 2, y: m.p1Y, w: 14, dx: 2, period: 8 },
      { type: 'elevator', x: m.el1, w: 7, speed: 3 },
      { type: 'seesaw', x: m.s1 + 15 },
      { type: 'platform', x: m.p2, y: m.p2Y, w: 20, dy: 1.3, period: 6, phase: 0.55 },
      { type: 'boost', x: m.b1, len: 30, accel: 14, maxSpeed: 28 },
      { type: 'piston', x: m.pi, speed: 8 },
      { type: 'platform', x: m.p3 - 2, y: m.p3Y, w: 16, dx: 2, period: 8 },
      { type: 'platform', x: m.p4, y: m.p4Y, w: 24, dy: 2.3, period: 7, phase: 0.55 },
      { type: 'elevator', x: m.el2, w: 7, speed: 3 },
      { type: 'seesaw', x: m.s3 + 15, len: 12, height: 1.5 },
      { type: 'boost', x: m.b2, len: 28, accel: 14, maxSpeed: 28 },
      { type: 'platform', x: m.p5 - 2, y: m.p5Y, w: 18, dx: 2, period: 8 },
      { type: 'platform', x: m.p6, y: m.p6Y, w: 30, dy: 3.3, period: 8, phase: 0.55 },
    ],
    coins: [
      { row: { x: 15, len: 24, count: 4, h: 1 } },
      { x: m.p1 + 6, h: 3 }, { x: m.el1 + 3.5, h: 8 }, { x: m.p2 + 10, h: 4 },
      { x: m.s1 + 21, h: 4 },
      { row: { x: m.b1 + 50, len: 60, count: 5, h: 6 } },
      { x: m.pi + 3, h: 7 },
      { x: m.p3 + 7, h: 4 }, { x: m.p4 + 12, h: 5 },
      { x: m.el2 + 3.5, h: 8 },
      { x: m.s3 + 21, h: 5 },
      { row: { x: m.b2 + 50, len: 70, count: 6, h: 7 } },
      { x: m.p5 + 8, h: 4 }, { x: m.p6 + 15, h: 6 },
      { row: { x: m.p6 + 50, len: 50, count: 4, h: 1 } },
    ],
    checkpoints: [m.b1 - 20, m.b2 - 49],
  };
}

// ---------- 5-7: flips, launch buttons and giant jumps ----------
function l7() {
  const t = track();
  t.flat(60).mark('j1').kicker(12, { rise: 3.5 }).hill(90, { height: -5 }).flat(30)
    .mark('p1').gap(6.5, { rise: 4 }).flat(20)
    .mark('j2').kicker(12, { rise: 4 }).hill(100, { height: -7 }).flat(60)
    .mark('j4').kicker(10, { rise: 2 }).lava(34).landing(40, { drop: 2 }).flat(20)
    .mark('p2').gap(6.5, { rise: 4 }).flat(20)
    .mark('j5').kicker(12, { rise: 3.5 }).hill(70, { height: -6 }).flat(10).mark('j6').kicker(12, { rise: 3.5 }).hill(70, { height: -6 }).flat(30)
    .mark('j7').kicker(14, { rise: 5 }).hill(130, { height: -9 }).flat(90);
  const m = t.m;
  return {
    ...MOON, id: '5-7', name: 'Σάλτο στα αστέρια', killY: -35, pieces: t.pieces,
    objects: [{ type: 'piston', x: m.p1, speed: 8 }, { type: 'piston', x: m.p2, speed: 8 }],
    coins: [
      { row: { x: 20, len: 24, count: 4, h: 1 } },
      { row: { x: m.j1 + 20, len: 80, count: 6, h: 7 } },
      { x: m.p1 + 3, h: 7 },
      { row: { x: m.j2 + 20, len: 90, count: 6, h: 7.8 } },
      { row: { x: m.j4 + 12, len: 40, count: 5, h: 6 } },
      { x: m.p2 + 3, h: 7 },
      { row: { x: m.j5 + 20, len: 60, count: 5, h: 7 } },
      { row: { x: m.j6 + 20, len: 60, count: 5, h: 7.8 } },
      { row: { x: m.j7 + 20, len: 120, count: 8, h: 7.8 } },
    ],
    checkpoints: [m.j4 - 43],
  };
}

// ---------- 5-8: boss ----------
function l8() {
  const M = { surface: 'metal' };
  const t = track();
  const g = jumpGate(5, { gravity: 3.24 });
  t.flat(50).mark('a').hill(50, { height: -4 }).flat(10).mark('k1').kicker(10, { rise: 2.4 }).lava(40).landing(40, { drop: 2.4 }).flat(20)
    .mark('l1').loop(8).flat(30).mark('l2').loop(10).flat(30)
    .mark('s1').flat(20).gap(8, { rise: 4 }).mark('e1').flat(30).mark('el').gap(6, { rise: 5 }).flat(30)
    .mark('c1').hill(60, { height: -6 }).flat(20)
    .mark('bt').flat(20).mark('d1').gap(20).flat(20)
    .mark('b1').gap(24).flat(10).mark('b2').gap(30).flat(70)
    .mark('pi').gap(6.5, { rise: 4 }).flat(30).mark('st').flat(30, M).mark('p1').gap(14).flat(20, M).mark('p2').gap(24).flat(20, M)
    .mark('l3').loop(12).flat(30)
    .gate(g, 'g').flat(10)
    .mark('j2').kicker(14, { rise: 5 }).hill(130, { height: -9 }).flat(100);
  const m = t.m;
  const lc = (k, r) => ({ x: m[k] + 0.87 * (r - 1), h: r - 0.5 * (r - 1) });
  return {
    ...MOON, id: '5-8', name: 'Η σκοτεινή πλευρά', killY: -35, pieces: t.pieces,
    objects: [
      { type: 'spring', x: m.s1 + 10, speed: 6 },
      { type: 'elevator', x: m.el, w: 6 },
      { type: 'drawbridge', x: m.d1, len: 20, button: m.bt + 5, time: 1.2, open: 5 },
      { type: 'bridge', x: m.b1, len: 24, delay: 0.45 },
      { type: 'bridge', x: m.b2, len: 30, delay: 0.45 },
      { type: 'platform', x: m.p1 - 2, y: m.p1Y, w: 16, dx: 2, period: 8 },
      { type: 'platform', x: m.p2 - 2, y: m.p2Y, w: 28, dx: 2, period: 7 },
      { type: 'piston', x: m.pi, speed: 8 },
      g.gate(m.g),
    ],
    coins: [
      { row: { x: 20, len: 24, count: 4, h: 1 } },
      { row: { x: m.a + 5, len: 40, count: 4, h: 4 } },
      { row: { x: m.k1 + 14, len: 44, count: 5, h: 5 } },
      lc('l1', 8), lc('l2', 10),
      { x: m.e1 - 12, h: 6 }, { x: m.e1, h: 6 }, { x: m.el + 3, h: 8 },
      { row: { x: m.c1 + 15, len: 40, count: 4, h: 6 } },
      { x: m.d1 + 10, h: 1.2 }, { x: m.b1 + 12, h: 1.2 }, { x: m.b2 + 15, h: 1.2 },
      { x: m.p1 + 7, h: 4 }, { x: m.p2 + 12, h: 5 }, { x: m.pi + 3, h: 7 },
      lc('l3', 12),
      { row: { x: m.g + 150, len: 50, count: 4, h: 6 } },
      { row: { x: m.j2 + 20, len: 120, count: 8, h: 7.8 } },
    ],
    checkpoints: [m.l1 - 20, m.st + 5, m.p2 - 12],
  };
}

// Rope bridges (levels/gates.js withRope): level id → [x, length].
const ROPES = {
  '5-3': [376, 44],
  '5-7': [344.5, 50],
};
// Bridges that are down only while their plate is pressed, and springs in front of walls: level id → [x, …].
const HOLDS = {
  '5-2': [281],
  '5-6': [235],
};
const SPRINGS = {
  '5-1': [276],
  '5-5': [135],
};
export const WORLD5 = [l1(), l2(), l3(), l4(), l5(), l6(), l7(), l8()].map(l => withExtras(l, { ropes: ROPES, holds: HOLDS, springs: SPRINGS }));
