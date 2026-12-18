// World 5: Moon («Φεγγάρι»). Low gravity (3.24 = 2 x the real moon), regolith, metal bases.
// Same level format as world1.js; objects: src/game/objects.js.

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
  for (const type of ['flat', 'slope', 'hill', 'kicker', 'landing', 'bumps', 'gap', 'steps', 'loop'])
    t[type] = (len, o = {}) => t.add(type === 'loop' ? { type, radius: len, ...o } : { type, len, ...o });
  return t;
}

const MOON = { start: { x: 0, y: 0 }, gravity: 3.24, surface: 'regolith' };

// ---------- 5-1 ----------
function l1() {
  const t = track();
  t.flat(50).mark('c1').hill(40, { height: -2 }).flat(30).hill(50, { height: -3 }).flat(30)
    .mark('c2').hill(60, { height: -3.5 }).flat(30).bumps(30, { height: 0.4, count: 6 }).flat(30)
    .mark('k1').kicker(8, { rise: 1.2 }).gap(20).landing(30, { drop: 1.2 }).flat(40)
    .mark('c3').hill(70, { height: -4 }).flat(30)
    .mark('k2').kicker(8, { rise: 1.5 }).gap(26).landing(30, { drop: 1.5 }).flat(40)
    .hill(40, { height: 3 }).flat(30).hill(80, { height: -4 }).flat(60)
    .mark('k3').kicker(8, { rise: 1.5 }).gap(30).landing(30, { drop: 1.5 }).flat(90);
  const m = t.m;
  return {
    ...MOON, id: '5-1', name: 'Πρώτο βήμα', killY: -25, targetTime: 72, pieces: t.pieces,
    coins: [
      { row: { x: 20, len: 24, count: 4, h: 1 } },
      { row: { x: m.c1 + 10, len: 20, count: 4, h: 4 } },
      { row: { x: m.c2 + 20, len: 20, count: 4, h: 5 } },
      { row: { x: m.k1 + 12, len: 24, count: 4, h: 3 } },
      { row: { x: m.c3 + 15, len: 40, count: 5, h: 6 } },
      { row: { x: m.k2 + 14, len: 30, count: 5, h: 4 } },
      { row: { x: m.k3 + 14, len: 30, count: 5, h: 5 } },
    ],
    checkpoints: [m.c3 - 20],
  };
}


// ---------- 5-2 ----------
function l2() {
  const t = track();
  t.flat(40).mark('a').hill(60, { height: -4 }).flat(20).mark('b').hill(80, { height: -5 }).flat(20)
    .mark('k1').kicker(10, { rise: 2 }).gap(36).landing(36, { drop: 2 }).flat(30)
    .mark('c').hill(50, { height: -3 }).hill(50, { height: 3 }).hill(60, { height: -5 }).flat(30)
    .mark('k2').kicker(10, { rise: 2.4 }).gap(44).landing(40, { drop: 2.4 }).flat(40)
    .mark('d').bumps(40, { height: 0.5, count: 8 }).flat(20).hill(90, { height: -6 }).flat(30)
    .mark('k3').kicker(10, { rise: 2 }).gap(30).landing(30, { drop: 2 }).flat(10)
    .mark('k4').kicker(10, { rise: 2.4 }).gap(40).landing(40, { drop: 2.4 }).flat(80);
  const m = t.m;
  return {
    ...MOON, id: '5-2', name: 'Κρατήρες', killY: -30, targetTime: 80, pieces: t.pieces,
    coins: [
      { row: { x: m.a + 5, len: 40, count: 5, h: 3 } },
      { row: { x: m.b + 10, len: 60, count: 6, h: 6 } },
      { row: { x: m.k1 + 14, len: 36, count: 5, h: 5 } },
      { row: { x: m.c + 20, len: 120, count: 7, h: 4 } },
      { row: { x: m.k2 + 14, len: 40, count: 5, h: 6 } },
      { row: { x: m.d + 60, len: 70, count: 5, h: 6 } },
      { row: { x: m.k3 + 14, len: 30, count: 4, h: 4 } },
      { row: { x: m.k4 + 14, len: 40, count: 5, h: 7 } },
    ],
    checkpoints: [m.k2 - 15],
  };
}

// ---------- 5-3: springs ----------
function l3() {
  const t = track();
  t.flat(50).mark('s1').flat(20).gap(8, { rise: 4 }).mark('e1').flat(90)
    .hill(50, { height: -3 }).flat(20).mark('s2').flat(20).gap(8, { rise: 4 }).mark('e2').flat(40)
    .mark('s3').flat(20).gap(8, { rise: 4 }).mark('e3').flat(100)
    .mark('k1').kicker(10, { rise: 2 }).gap(34).landing(36, { drop: 2 }).flat(30)
    .hill(60, { height: -4 }).flat(30).mark('s5').flat(20).gap(8, { rise: 5 }).mark('e5').flat(120)
    .mark('k2').kicker(10, { rise: 2.4 }).gap(40).landing(40, { drop: 2.4 }).flat(80);
  const m = t.m;
  return {
    ...MOON, id: '5-3', name: 'Ελατήρια', killY: -30, targetTime: 70, pieces: t.pieces,
    objects: [
      { type: 'spring', x: m.s1 + 10, speed: 6 },
      { type: 'spring', x: m.s2 + 10, speed: 6 },
      { type: 'spring', x: m.s3 + 10, speed: 6 },
      { type: 'spring', x: m.s5 + 10, speed: 7.5 },
    ],
    coins: [
      { x: m.e1 - 14, h: 5 }, { x: m.e1 - 4, h: 7 }, { x: m.e1 + 8, h: 5 },
      { row: { x: m.e1 + 30, len: 40, count: 4, h: 1 } },
      { x: m.e2 - 12, h: 6 }, { x: m.e2, h: 6 },
      { x: m.e3 - 12, h: 6 }, { x: m.e3, h: 6.5 },
      { row: { x: m.e3 + 30, len: 40, count: 4, h: 1 } },
      { row: { x: m.k1 + 14, len: 30, count: 4, h: 5 } },
      { x: m.e5 - 14, h: 7 }, { x: m.e5 - 4, h: 8 }, { x: m.e5 + 10, h: 7 },
      { row: { x: m.e5 + 40, len: 60, count: 5, h: 1 } },
      { row: { x: m.k2 + 14, len: 36, count: 5, h: 5 } },
    ],
    checkpoints: [m.s3 - 20],
  };
}

// ---------- 5-4: loops ----------
function l4() {
  const t = track();
  t.flat(50).mark('l1').loop(6).flat(60).hill(60, { height: -4 }).flat(20)
    .mark('l2').loop(8).flat(60).mark('k1').kicker(10, { rise: 2 }).gap(34).landing(36, { drop: 2 }).flat(40)
    .mark('l3').loop(10).flat(40).mark('l4').loop(6).flat(60)
    .hill(70, { height: -5 }).flat(30).mark('l5').loop(12).flat(80)
    .mark('k2').kicker(10, { rise: 2.4 }).gap(40).landing(40, { drop: 2.4 }).flat(30)
    .mark('l6').loop(8).flat(30).mark('l7').loop(10).flat(100);
  const m = t.m;
  const lc = (k, r) => ({ x: m[k] + 0.87 * (r - 1), h: r - 0.5 * (r - 1) });
  return {
    ...MOON, id: '5-4', name: 'Σεληνιακοί βρόχοι', killY: -30, targetTime: 90, pieces: t.pieces,
    coins: [
      { row: { x: 20, len: 24, count: 4, h: 1 } },
      lc('l1', 6), lc('l2', 8), lc('l3', 10), lc('l4', 6), lc('l5', 12), lc('l6', 8), lc('l7', 10),
      { row: { x: m.l1 + 20, len: 60, count: 5, h: 5 } },
      { row: { x: m.k1 + 14, len: 36, count: 5, h: 5 } },
      { row: { x: m.l4 + 20, len: 100, count: 6, h: 5 } },
      { row: { x: m.k2 + 14, len: 40, count: 5, h: 6 } },
    ],
    checkpoints: [m.l3 - 20],
  };
}

// ---------- 5-5: crumbling bridges ----------
function l5() {
  const t = track();
  t.flat(50).mark('b1').gap(16).flat(40).mark('b2').gap(24).flat(40)
    .hill(60, { height: -4 }).flat(20).mark('b3').gap(30).flat(30)
    .mark('k1').kicker(10, { rise: 2 }).gap(36).landing(36, { drop: 2 }).flat(30)
    .mark('b4').gap(20).flat(10).mark('b5').gap(20).flat(10).mark('b6').gap(20).flat(50)
    .hill(60, { height: -5 }).flat(20).mark('b7').gap(40).flat(40)
    .mark('k2').kicker(10, { rise: 2.4 }).gap(40).landing(40, { drop: 2.4 }).flat(30)
    .mark('b8').gap(36).flat(100);
  const m = t.m;
  const over = (k, len, h = 1.2) => ({ x: m[k] + len / 2, h });
  return {
    ...MOON, id: '5-5', name: 'Γέφυρες που σπάνε', killY: -30, targetTime: 70, pieces: t.pieces,
    objects: [
      { type: 'bridge', x: m.b1, len: 16, delay: 0.5 },
      { type: 'bridge', x: m.b2, len: 24, delay: 0.5 },
      { type: 'bridge', x: m.b3, len: 30, delay: 0.5 },
      { type: 'bridge', x: m.b4, len: 20, delay: 0.4 },
      { type: 'bridge', x: m.b5, len: 20, delay: 0.4 },
      { type: 'bridge', x: m.b6, len: 20, delay: 0.4 },
      { type: 'bridge', x: m.b7, len: 40, delay: 0.5 },
      { type: 'bridge', x: m.b8, len: 36, delay: 0.5 },
    ],
    coins: [
      over('b1', 16), over('b2', 24), over('b3', 30), over('b4', 20), over('b5', 20), over('b6', 20),
      over('b7', 40), over('b8', 36),
      { row: { x: m.b3 - 70, len: 50, count: 4, h: 5 } },
      { row: { x: m.k1 + 14, len: 36, count: 5, h: 5 } },
      { row: { x: m.k2 + 14, len: 40, count: 5, h: 6 } },
      { row: { x: m.b7 + 5, len: 30, count: 4, h: 6 } },
      { row: { x: 20, len: 24, count: 4, h: 1 } },
    ],
    checkpoints: [m.b4 - 20],
  };
}


// ---------- 5-6: the station (metal, platforms, boosts, seesaws) ----------
function l6() {
  const M = { surface: 'metal' };
  const t = track();
  t.flat(50, M).mark('p1').gap(12).flat(70, M).mark('p2').gap(20, { rise: 1 }).flat(50, M)
    .mark('s1').flat(60, M).mark('s2').flat(60, M)
    .mark('b1').flat(40, M).kicker(8, { rise: 1.5, ...M }).gap(60).landing(40, { drop: 1.5, ...M }).flat(30, M)
    .mark('p3').gap(14).flat(70, M).mark('p4').gap(24, { rise: 2 }).flat(50, M)
    .hill(60, { height: -4 }).flat(20).mark('s3').flat(60, M)
    .mark('b2').flat(30, M).kicker(10, { rise: 2, ...M }).gap(52).landing(40, { drop: 2, ...M }).flat(30, M)
    .mark('p5').gap(16).flat(70, M).mark('p6').gap(30, { rise: 3 }).flat(100, M);
  const m = t.m;
  return {
    ...MOON, id: '5-6', name: 'Σταθμός Άλφα', killY: -30, targetTime: 150, pieces: t.pieces,
    objects: [
      { type: 'platform', x: m.p1 - 2, y: m.p1Y, w: 14, dx: 2, period: 8 },
      { type: 'platform', x: m.p2, y: m.p2Y, w: 20, dy: 1.3, period: 6, phase: 0.55 },
      { type: 'seesaw', x: m.s1 + 20 },
      { type: 'seesaw', x: m.s2 + 20, len: 12, height: 1.5 },
      { type: 'boost', x: m.b1, len: 30, accel: 14, maxSpeed: 28 },
      { type: 'platform', x: m.p3 - 2, y: m.p3Y, w: 16, dx: 2, period: 8 },
      { type: 'platform', x: m.p4, y: m.p4Y, w: 24, dy: 2.3, period: 7, phase: 0.55 },
      { type: 'seesaw', x: m.s3 + 20, len: 12, height: 1.5 },
      { type: 'boost', x: m.b2, len: 28, accel: 14, maxSpeed: 28 },
      { type: 'platform', x: m.p5 - 2, y: m.p5Y, w: 18, dx: 2, period: 8 },
      { type: 'platform', x: m.p6, y: m.p6Y, w: 30, dy: 3.3, period: 8, phase: 0.55 },
    ],
    coins: [
      { row: { x: 15, len: 24, count: 4, h: 1 } },
      { x: m.p1 + 6, h: 3 }, { x: m.p2 + 10, h: 4 },
      { x: m.s1 + 26, h: 4 }, { x: m.s2 + 26, h: 5 },
      { row: { x: m.b1 + 50, len: 60, count: 5, h: 6 } },
      { x: m.p3 + 7, h: 4 }, { x: m.p4 + 12, h: 5 },
      { row: { x: m.s3 - 70, len: 50, count: 4, h: 4 } },
      { x: m.s3 + 26, h: 5 },
      { row: { x: m.b2 + 50, len: 70, count: 6, h: 7 } },
      { x: m.p5 + 8, h: 4 }, { x: m.p6 + 15, h: 6 },
      { row: { x: m.p6 + 50, len: 50, count: 4, h: 1 } },
    ],
    checkpoints: [m.b1 - 20, m.b2 - 20],
  };
}

// ---------- 5-7: flips and giant jumps ----------
function l7() {
  const t = track();
  t.flat(70).mark('j1').kicker(12, { rise: 3.5 }).hill(90, { height: -5 }).flat(60)
    .mark('j2').kicker(12, { rise: 4 }).hill(110, { height: -7 }).flat(60)
    .mark('j4').kicker(10, { rise: 2 }).gap(38).landing(40, { drop: 2 }).flat(60)
    .mark('j5').kicker(12, { rise: 3.5 }).hill(80, { height: -6 }).flat(20).mark('j6').kicker(12, { rise: 3.5 }).hill(80, { height: -6 }).flat(60)
    .mark('j7').kicker(14, { rise: 5 }).hill(140, { height: -9 }).flat(100);
  const m = t.m;
  return {
    ...MOON, id: '5-7', name: 'Σάλτο στα αστέρια', killY: -35, targetTime: 88, pieces: t.pieces,
    coins: [
      { row: { x: 20, len: 24, count: 4, h: 1 } },
      { row: { x: m.j1 + 20, len: 80, count: 6, h: 7 } },
      { row: { x: m.j2 + 20, len: 100, count: 7, h: 7.8 } },
      { row: { x: m.j4 + 12, len: 40, count: 5, h: 6 } },
      { row: { x: m.j5 + 20, len: 70, count: 5, h: 7 } },
      { row: { x: m.j6 + 20, len: 70, count: 5, h: 7.8 } },
      { row: { x: m.j7 + 20, len: 130, count: 8, h: 7.8 } },
    ],
    checkpoints: [m.j4 - 25],
  };
}

// ---------- 5-8: boss ----------
function l8() {
  const M = { surface: 'metal' };
  const t = track();
  t.flat(50).mark('a').hill(60, { height: -4 }).flat(20).mark('k1').kicker(10, { rise: 2.4 }).gap(40).landing(40, { drop: 2.4 }).flat(30)
    .mark('l1').loop(8).flat(40).mark('l2').loop(10).flat(50)
    .mark('s1').flat(20).gap(8, { rise: 4 }).mark('e1').flat(60).mark('c1').hill(80, { height: -6 }).flat(30)
    .mark('b1').gap(24).flat(10).mark('b2').gap(24).flat(10).mark('b3').gap(30).flat(40)
    .mark('st').flat(30, M).mark('p1').gap(14).flat(30, M).mark('p2').gap(24).flat(40, M).mark('s2').flat(40, M)
    .mark('bo').flat(30, M).kicker(10, { rise: 2, ...M }).gap(40).landing(40, { drop: 2, ...M }).flat(30, M)
    .mark('l3').loop(12).flat(60)
    .mark('j2').kicker(14, { rise: 5 }).hill(130, { height: -9 }).flat(100);
  const m = t.m;
  const lc = (k, r) => ({ x: m[k] + 0.87 * (r - 1), h: r - 0.5 * (r - 1) });
  return {
    ...MOON, id: '5-8', name: 'Η σκοτεινή πλευρά', killY: -35, targetTime: 107, pieces: t.pieces,
    objects: [
      { type: 'spring', x: m.s1 + 10, speed: 6 },
      { type: 'bridge', x: m.b1, len: 24, delay: 0.45 },
      { type: 'bridge', x: m.b2, len: 24, delay: 0.45 },
      { type: 'bridge', x: m.b3, len: 30, delay: 0.45 },
      { type: 'platform', x: m.p1 - 2, y: m.p1Y, w: 16, dx: 2, period: 8 },
      { type: 'platform', x: m.p2 - 2, y: m.p2Y, w: 28, dx: 2, period: 7 },
    ],
    coins: [
      { row: { x: 20, len: 24, count: 4, h: 1 } },
      { row: { x: m.a + 5, len: 50, count: 5, h: 4 } },
      { row: { x: m.k1 + 14, len: 44, count: 5, h: 5 } },
      lc('l1', 8), lc('l2', 10),
      { x: m.e1 - 12, h: 6 }, { x: m.e1, h: 6 },
      { row: { x: m.c1 + 15, len: 50, count: 4, h: 6 } },
      { x: m.b1 + 12, h: 1.2 }, { x: m.b2 + 12, h: 1.2 }, { x: m.b3 + 15, h: 1.2 },
      { x: m.p1 + 7, h: 4 }, { x: m.p2 + 12, h: 5 },
      { row: { x: m.bo + 50, len: 60, count: 5, h: 7 } },
      lc('l3', 12),
      { row: { x: m.j2 + 20, len: 120, count: 8, h: 7.8 } },
    ],
    checkpoints: [m.l1 - 20, m.st + 5, m.l3 - 25],
  };
}

export const WORLD5 = [l1(), l2(), l3(), l4(), l5(), l6(), l7(), l8()];
