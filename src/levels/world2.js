// World 2: Desert («Έρημος»). Default surface: sand (soft), with rock and old asphalt for run-ups.
// Format: see world1.js. Here a piece may carry `at: 'name'`; marks(pieces) maps names to the
// piece's start x, so coins, checkpoints and objects can be placed relative to the track.

import { jumpGate, withExtras } from './gates.js';

const marks = pieces => {
  const m = {};
  let x = 0;
  for (const p of pieces) {
    if (p.at) m[p.at] = x;
    x += p.type === 'loop' ? (p.len ?? 4) : p.len;
  }
  m.end = x;
  return m;
};

// A jump: run-up is the caller's job. Kicker + pit + landing on the down-slope.
const jump = (at, kr, gap, drop, gapRise = 0, klen = 8, pit = 'gap') => [
  { type: 'kicker', len: klen, rise: kr, surface: 'rock', at },
  { type: pit, len: gap, rise: gapRise },
  { type: 'landing', len: Math.max(14, drop * 6 + 6), drop, surface: 'sand' },
];

// Coins along the arc of a jump that starts at the kicker mark x.
const arcCoins = (x, klen, gap, h = 3) => [
  { x: x + klen + gap * 0.2, h: h * 0.7 }, { x: x + klen + gap * 0.5, h }, { x: x + klen + gap * 0.8, h: h * 0.7 },
];

const level = (meta, pieces, make) => ({
  start: { x: 0, y: 0 }, surface: 'sand', ...meta, pieces, objects: [], ...make(marks(pieces)),
});

// Launch button: a 6.5 m pit with a 4 m piston slab; the car is thrown up onto a ledge `rise` m higher.
const piston = (at, rise = 4, after = 24) => [
  { type: 'flat', len: 44, surface: 'rock' }, // the car has to brake to a crawl first
  { type: 'gap', len: 6.5, rise, at },
  { type: 'flat', len: after, surface: 'rock' },
];

// Lift in a pit of width w; the far ledge is `rise` m higher.
const lift = (at, w = 6, rise = 5, after = 24) => [
  { type: 'flat', len: 44, surface: 'rock' },
  { type: 'gap', len: w, rise, at },
  { type: 'flat', len: after, surface: 'rock' },
];

// Level pit crossed by a drawbridge; `at` is the pit start, the button sits 'before' m ahead of it.
const draw = (at, len, before = 26) => [
  { type: 'flat', len: before, surface: 'rock', at: at + 'B' },
  { type: 'gap', len, at },
  { type: 'flat', len: 24, surface: 'rock' },
];
const bridgeAt = (m, at, len, before, time, open) =>
  ({ type: 'drawbridge', x: m[at], len, button: m[at] - before + 4, time, open });


const g1 = jumpGate(1), g2 = jumpGate(2);

const RAW = [
  // 2-1: boost pads, gently, and the first launch button.
  level({ id: '2-1', name: 'Καυτή άμμος', killY: -20 }, [
    { type: 'flat', len: 40, surface: 'asphalt' },
    { type: 'flat', len: 30, at: 'a' },
    { type: 'hill', len: 40, height: 2 },
    { type: 'flat', len: 20 },
    { type: 'hill', len: 50, height: 3 },
    { type: 'flat', len: 20, surface: 'rock' },
    { type: 'flat', len: 30, surface: 'rock', at: 'b1' },
    ...jump('k1', 1.5, 22, 1.5),
    { type: 'flat', len: 30 },
    ...piston('p1', 3),
    { type: 'bumps', len: 30, height: 0.25, count: 8, at: 'bm' },
    { type: 'flat', len: 20 },
    { type: 'hill', len: 60, height: 4, at: 'dune' },
    { type: 'flat', len: 30, surface: 'rock', at: 'r2' },
    ...jump('k2', 1.5, 16, 1.5),
    { type: 'flat', len: 30, at: 'c' },
    { type: 'flat', len: 30, surface: 'rock', at: 'b3' },
    ...jump('k3', 1.8, 34, 1.8, 0, 8, 'lava'),
    { type: 'flat', len: 40 },
    { type: 'hill', len: 50, height: 3 },
    { type: 'flat', len: 100, surface: 'asphalt' },
  ], m => ({
    objects: [
      { type: 'boost', x: m.b1 + 8, len: 12, accel: 14, maxSpeed: 30 },
      { type: 'boost', x: m.b3 + 6, len: 16, accel: 16, maxSpeed: 32 },
      { type: 'piston', x: m.p1 },
    ],
    coins: [
      { row: { x: 20, len: 24, count: 4, h: 1 } },
      { row: { x: m.a + 10, len: 40, count: 5, h: 1 } },
      ...arcCoins(m.k1, 8, 22),
      { x: m.p1 + 2, h: 5.5 },
      { row: { x: m.bm, len: 30, count: 5, h: 1 } },
      { x: m.dune + 30, h: 5.5 },
      ...arcCoins(m.k2, 8, 16),
      { row: { x: m.c + 5, len: 25, count: 4, h: 1 } },
      ...arcCoins(m.k3, 8, 34, 4),
      { row: { x: m.end - 90, len: 40, count: 5, h: 1.2 } },
    ],
    checkpoints: [m.r2 - 30],
  })),

  // 2-2: dunes, a drawbridge and a launch button before the big jumps.
  level({ id: '2-2', name: 'Θεόρατες θίνες', killY: -25 }, [
    { type: 'flat', len: 40, surface: 'asphalt' },
    { type: 'hill', len: 50, height: 3, at: 'd1' },
    { type: 'hill', len: 60, height: 4.5, at: 'd2' },
    ...draw('db', 12, 26),
    { type: 'flat', len: 20, surface: 'rock', at: 'b1' },
    ...jump('k1', 2.2, 18, 2.5, 0, 10),
    { type: 'flat', len: 20 },
    { type: 'hill', len: 70, height: 5, at: 'd3' },
    { type: 'hill', len: 40, height: -1.5 },
    { type: 'hill', len: 70, height: 6, at: 'd4' },
    { type: 'flat', len: 30, at: 'cp' },
    ...piston('p1', 4, 40),
    { type: 'flat', len: 20, surface: 'rock', at: 'b2' },
    ...jump('k2', 1.5, 30, 2, 0, 8, 'lava'),
    { type: 'flat', len: 20 },
    { type: 'bumps', len: 30, height: 0.3, count: 8, at: 'bm' },
    { type: 'flat', len: 20, surface: 'rock', at: 'b3' },
    ...jump('k3', 2.5, 18, 3, -1.5, 10),
    { type: 'flat', len: 20 },
    { type: 'hill', len: 60, height: 4 },
    { type: 'hill', len: 60, height: 5.5, at: 'd5' },
    { type: 'flat', len: 100, surface: 'asphalt' },
  ], m => ({
    objects: [
      bridgeAt(m, 'db', 12, 26, 1.6, 0),
      { type: 'piston', x: m.p1 },
      { type: 'boost', x: m.b2 + 4, len: 14, accel: 15, maxSpeed: 31 },
    ],
    coins: [
      { row: { x: m.d1, len: 60, count: 6, h: 1 } },
      { x: m.d2 + 30, h: 6.5 },
      { x: m.db + 6, h: 3 },
      ...arcCoins(m.k1, 10, 18, 3.5),
      { row: { x: m.d3 + 10, len: 50, count: 5, h: 1.5 } },
      { x: m.d4 + 35, h: 7 },
      { x: m.p1 + 2, h: 6 },
      ...arcCoins(m.k2, 8, 30, 4),
      { row: { x: m.bm, len: 30, count: 5, h: 1 } },
      ...arcCoins(m.k3, 10, 18, 3.5),
      { row: { x: m.d5 - 10, len: 50, count: 5, h: 1.2 } },
      { x: m.d5 + 30, h: 7 },
    ],
    checkpoints: [m.cp],
  })),

  // 2-3: ruined steps, a lift up a ruined wall, and the first engine gate (level 1).
  level({ id: '2-3', name: 'Ερείπια στην άμμο', killY: -25 }, [
    { type: 'flat', len: 40, surface: 'asphalt' },
    { type: 'bumps', len: 40, height: 0.3, count: 10, at: 'bm1' },
    { type: 'flat', len: 20 },
    { type: 'steps', len: 12, rise: 1.8, count: 9, surface: 'rock', at: 's1' },
    { type: 'flat', len: 20, surface: 'rock' },
    { type: 'steps', len: 12, rise: -1.8, count: 9, surface: 'rock' },
    { type: 'flat', len: 20 },
    { type: 'flat', len: 26, surface: 'rock', at: 'b1' },
    ...jump('k1', 2.4, 18, 2.4, 0, 10),
    { type: 'flat', len: 20 },
    { type: 'hill', len: 50, height: 3.5, at: 'd1' },
    { type: 'bumps', len: 36, height: 0.35, count: 9, at: 'bm2' },
    { type: 'flat', len: 20, at: 'cp' },
    ...lift('e1', 6, 5),
    { type: 'landing', len: 36, drop: 5, surface: 'rock' },
    { type: 'flat', len: 20, surface: 'asphalt' },
    ...g1.pieces.map((p, i) => i ? p : { ...p, at: 'g' }),
    { type: 'flat', len: 20 },
    { type: 'bumps', len: 36, height: 0.4, count: 9, at: 'bm3' },
    { type: 'flat', len: 20, surface: 'rock' },
    { type: 'steps', len: 20, rise: 3, count: 15, surface: 'rock', at: 's3' },
    { type: 'steps', len: 20, rise: -3, count: 15, surface: 'rock' },
    { type: 'flat', len: 80 },
  ], m => ({
    objects: [
      { type: 'elevator', x: m.e1, w: 6 },
      g1.gate(m.g),
    ],
    coins: [
      { row: { x: m.bm1, len: 40, count: 6, h: 1 } },
      { x: m.s1 + 6, h: 3.5 }, { x: m.s1 + 10, h: 4 },
      ...arcCoins(m.k1, 10, 18, 3.5),
      { row: { x: m.d1, len: 50, count: 5, h: 1.5 } },
      { row: { x: m.bm2, len: 36, count: 6, h: 1 } },
      { x: m.e1 + 3, h: 7 },
      ...arcCoins(m.g + 130, 10, g1.gap, 5),
      { row: { x: m.bm3, len: 36, count: 6, h: 1 } },
      { row: { x: m.s3, len: 40, count: 6, h: 1.2 } },
      { x: m.end - 60, h: 2 },
    ],
    checkpoints: [m.cp],
  })),

  // 2-4: a crumbling bridge, a timed drawbridge, a launch button and a lava ravine.
  level({ id: '2-4', name: 'Σαθρή γέφυρα', killY: -30 }, [
    { type: 'flat', len: 40, surface: 'asphalt' },
    { type: 'hill', len: 50, height: 3 },
    { type: 'flat', len: 20, surface: 'rock' },
    { type: 'flat', len: 24, surface: 'rock', at: 'b1' },
    ...jump('k1', 2.4, 17, 2.8, 0, 10, 'lava'),
    { type: 'flat', len: 24, surface: 'rock' },
    { type: 'flat', len: 12, surface: 'rock', at: 'br1' },
    { type: 'gap', len: 16 },
    { type: 'flat', len: 30, surface: 'rock' },
    { type: 'hill', len: 60, height: 5, at: 'd1' },
    ...draw('db', 14, 28),
    { type: 'flat', len: 30, at: 'cp' },
    { type: 'flat', len: 20, surface: 'rock', at: 'b2' },
    ...jump('k2', 1.8, 36, 2, 0, 8, 'lava'),
    { type: 'flat', len: 24 },
    { type: 'flat', len: 12, surface: 'rock', at: 'br2' },
    { type: 'gap', len: 24 },
    { type: 'flat', len: 20, surface: 'rock' },
    ...piston('p1', 4),
    { type: 'flat', len: 36, surface: 'rock', at: 'b3' },
    ...jump('k3', 2.8, 18, 5, 0, 10),
    { type: 'flat', len: 24 },
    { type: 'hill', len: 60, height: 4.5, at: 'd2' },
    { type: 'flat', len: 100, surface: 'asphalt' },
  ], m => ({
    objects: [
      { type: 'boost', x: m.b2 + 4, len: 14, accel: 15, maxSpeed: 31 },
      { type: 'boost', x: m.b3 + 4, len: 16, accel: 15, maxSpeed: 28 },
      { type: 'bridge', x: m.br1 + 12, len: 16, delay: 0.7 },
      { type: 'bridge', x: m.br2 + 12, len: 24, delay: 0.6 },
      bridgeAt(m, 'db', 14, 28, 1.6, 6),
      { type: 'piston', x: m.p1 },
    ],
    coins: [
      { row: { x: 50, len: 40, count: 5, h: 1 } },
      ...arcCoins(m.k1, 10, 17, 3.5),
      { row: { x: m.br1 + 6, len: 36, count: 6, h: 1.2 } },
      { x: m.d1 + 30, h: 6.5 },
      { x: m.db + 7, h: 3 },
      ...arcCoins(m.k2, 8, 36, 4.5),
      { row: { x: m.br2 + 6, len: 40, count: 6, h: 1.2 } },
      { x: m.p1 + 2, h: 6 },
      ...arcCoins(m.k3, 10, 18, 4),
      { x: m.d2 + 30, h: 6 },
    ],
    checkpoints: [m.cp],
  })),

  // 2-5: the old road: asphalt boost chains, big lava jumps, a launch button and a timed bridge.
  level({ id: '2-5', name: 'Ο παλιός δρόμος', killY: -30 }, [
    { type: 'flat', len: 50, surface: 'asphalt' },
    { type: 'flat', len: 20, surface: 'asphalt', at: 'b1' },
    ...jump('k1', 2, 26, 2, 0, 8, 'lava'),
    { type: 'flat', len: 20, surface: 'asphalt' },
    { type: 'flat', len: 20, surface: 'asphalt', at: 'b2' },
    ...jump('k2', 1.8, 48, 2, 0, 8, 'lava'),
    { type: 'flat', len: 20 },
    { type: 'hill', len: 60, height: 5, at: 'd1' },
    { type: 'hill', len: 50, height: 6, at: 'd2' },
    ...draw('db', 16, 30),
    { type: 'flat', len: 20, surface: 'asphalt', at: 'cp' },
    { type: 'flat', len: 20, surface: 'asphalt', at: 'b3' },
    ...jump('k3', 2.5, 17, 3, 0, 10),
    { type: 'flat', len: 20 },
    ...piston('p1', 3.5, 48),
    { type: 'flat', len: 20, surface: 'asphalt', at: 'b4' },
    ...jump('k4', 1.6, 44, 2, 0, 8, 'lava'),
    { type: 'flat', len: 20 },
    { type: 'hill', len: 50, height: 4 },
    { type: 'flat', len: 30, surface: 'asphalt' },
    { type: 'flat', len: 20, surface: 'asphalt', at: 'b5' },
    ...jump('k5', 2, 30, 2.5, 0, 8, 'lava'),
    { type: 'flat', len: 100, surface: 'asphalt' },
  ], m => ({
    objects: [
      { type: 'boost', x: m.b1 + 2, len: 14, accel: 15, maxSpeed: 31 },
      { type: 'boost', x: m.b2 + 2, len: 16, accel: 16, maxSpeed: 32 },
      bridgeAt(m, 'db', 16, 30, 1.8, 7),
      { type: 'boost', x: m.b3 + 2, len: 14, accel: 15, maxSpeed: 31 },
      { type: 'piston', x: m.p1 },
      { type: 'boost', x: m.b4 + 0, len: 18, accel: 16, maxSpeed: 34 },
      { type: 'boost', x: m.b5 + 2, len: 14, accel: 15, maxSpeed: 31 },
    ],
    coins: [
      { row: { x: 20, len: 30, count: 4, h: 1 } },
      ...arcCoins(m.k1, 8, 26, 4),
      ...arcCoins(m.k2, 8, 48, 5),
      { x: m.d1 + 30, h: 6.5 }, { x: m.d2 + 30, h: 7.5 },
      { x: m.db + 8, h: 3 },
      ...arcCoins(m.k3, 10, 17, 3.5),
      { x: m.p1 + 2, h: 6 },
      ...arcCoins(m.k4, 8, 44, 5),
      ...arcCoins(m.k5, 8, 30, 4.5),
    ],
    checkpoints: [m.cp],
  })),

  // 2-6: loops in the desert, an elevator and the second engine gate (level 2).
  level({ id: '2-6', name: 'Κύκλος στο σύννεφο σκόνης', killY: -30 }, [
    { type: 'flat', len: 40, surface: 'asphalt' },
    { type: 'hill', len: 40, height: 3 },
    { type: 'flat', len: 30, surface: 'asphalt' },
    { type: 'flat', len: 20, surface: 'asphalt', at: 'b0' },
    { type: 'loop', radius: 3.5, surface: 'asphalt', at: 'loop1' },
    { type: 'flat', len: 30, surface: 'asphalt' },
    { type: 'bumps', len: 30, height: 0.35, count: 8, at: 'bm' },
    { type: 'flat', len: 20, surface: 'asphalt' },
    ...g2.pieces.map((p, i) => i ? p : { ...p, at: 'g' }),
    { type: 'flat', len: 20 },
    { type: 'hill', len: 60, height: 5, at: 'd1' },
    { type: 'flat', len: 30, surface: 'rock', at: 'cp' },
    ...lift('e1', 6, 4.5),
    { type: 'flat', len: 20, surface: 'asphalt', at: 'b2' },
    ...jump('k2', 2.2, 38, 4.5, 0, 8, 'lava'),
    { type: 'flat', len: 20 },
    { type: 'flat', len: 30, surface: 'asphalt' },
    { type: 'loop', radius: 4, surface: 'asphalt', at: 'loop2' },
    { type: 'flat', len: 30, surface: 'asphalt' },
    { type: 'flat', len: 20, surface: 'rock', at: 'b3' },
    ...jump('k3', 2.8, 18, 3.4, 0, 10, 'lava'),
    { type: 'flat', len: 20 },
    { type: 'hill', len: 60, height: 4.5 },
    { type: 'flat', len: 100, surface: 'asphalt' },
  ], m => ({
    objects: [
      { type: 'boost', x: m.b0 + 2, len: 16, accel: 14, maxSpeed: 26 },
      g2.gate(m.g),
      { type: 'elevator', x: m.e1, w: 6 },
      { type: 'boost', x: m.b2 + 2, len: 16, accel: 16, maxSpeed: 32 },
    ],
    coins: [
      { row: { x: 50, len: 30, count: 5, h: 1 } },
      { x: m.loop1 + 3.5, h: 6.5 }, { x: m.loop1 + 3.5, h: 3.6 },
      { row: { x: m.bm, len: 30, count: 5, h: 1 } },
      ...arcCoins(m.g + 130, 10, g2.gap, 5),
      { x: m.d1 + 30, h: 6.5 },
      { x: m.e1 + 3, h: 7 },
      ...arcCoins(m.k2, 8, 38, 5),
      { x: m.loop2 + 4, h: 7.5 }, { x: m.loop2 + 4, h: 4 },
      ...arcCoins(m.k3, 10, 18, 4),
      { row: { x: m.end - 150, len: 60, count: 6, h: 1.5 } },
    ],
    checkpoints: [m.cp],
  })),

  // 2-7: bridges, drawbridges, lifts and lava ravines.
  level({ id: '2-7', name: 'Φαράγγι του ήλιου', killY: -40 }, [
    { type: 'flat', len: 40, surface: 'asphalt' },
    { type: 'hill', len: 50, height: 4 },
    ...draw('db1', 16, 28),
    { type: 'flat', len: 20, surface: 'rock', at: 'b1' },
    ...jump('k1', 2, 44, 2.5, 0, 8, 'lava'),
    { type: 'flat', len: 20 },
    { type: 'hill', len: 70, height: 6, at: 'd1' },
    ...piston('p1', 4),
    { type: 'flat', len: 20, surface: 'rock', at: 'cp' },
    { type: 'flat', len: 12, surface: 'rock', at: 'br2' },
    { type: 'gap', len: 26 },
    { type: 'flat', len: 16, surface: 'rock' },
    { type: 'flat', len: 12, surface: 'rock', at: 'br3' },
    { type: 'gap', len: 20, rise: -1 },
    { type: 'flat', len: 50, surface: 'rock' },
    { type: 'flat', len: 20, surface: 'asphalt', at: 'b2' },
    ...jump('k2', 2.4, 46, 3.5, 0, 8, 'lava'),
    { type: 'flat', len: 20 },
    ...lift('e1', 6, 5),
    ...draw('db2', 12, 26),
    { type: 'flat', len: 36, surface: 'rock', at: 'b3' },
    ...jump('k3', 3, 18, 5, 0, 10, 'lava'),
    { type: 'flat', len: 20 },
    { type: 'hill', len: 60, height: 5, at: 'd2' },
    { type: 'flat', len: 100, surface: 'asphalt' },
  ], m => ({
    objects: [
      bridgeAt(m, 'db1', 16, 28, 1.6, 6),
      { type: 'boost', x: m.b1 + 2, len: 14, accel: 20, maxSpeed: 32 },
      { type: 'piston', x: m.p1 },
      { type: 'bridge', x: m.br2 + 12, len: 26, delay: 0.55 },
      { type: 'bridge', x: m.br3 + 12, len: 20, delay: 0.5 },
      { type: 'boost', x: m.b2 + 2, len: 16, accel: 16, maxSpeed: 33 },
      { type: 'elevator', x: m.e1, w: 6 },
      bridgeAt(m, 'db2', 12, 26, 1.4, 6),
      { type: 'boost', x: m.b3 + 4, len: 16, accel: 15, maxSpeed: 28 },
    ],
    coins: [
      { row: { x: 50, len: 40, count: 5, h: 1 } },
      { x: m.db1 + 8, h: 3 },
      ...arcCoins(m.k1, 8, 44, 4.5),
      { x: m.d1 + 35, h: 8 },
      { x: m.p1 + 2, h: 6 },
      { row: { x: m.br2 + 6, len: 36, count: 6, h: 1.2 } },
      { row: { x: m.br3 + 6, len: 28, count: 5, h: 1.2 } },
      ...arcCoins(m.k2, 8, 46, 5.5),
      { x: m.e1 + 3, h: 7 },
      ...arcCoins(m.k3, 10, 18, 4.5),
      { x: m.d2 + 30, h: 7 },
    ],
    checkpoints: [m.cp],
  })),

  // 2-8: boss, «Η Σφίγγα» — every contraption, an engine gate and a huge boosted lava jump.
  level({ id: '2-8', name: 'Η Σφίγγα', killY: -40 }, [
    { type: 'flat', len: 40, surface: 'asphalt' },
    { type: 'hill', len: 50, height: 4 },
    { type: 'hill', len: 60, height: 5.5 },
    { type: 'flat', len: 20, surface: 'rock' },
    { type: 'flat', len: 20, surface: 'rock', at: 'b1' },
    ...jump('k1', 2, 40, 2.5, 0, 8, 'lava'),
    { type: 'flat', len: 20 },
    ...piston('p1', 4),
    { type: 'flat', len: 6, at: 'bm1' },
    ...lift('e1', 6, 5),
    { type: 'landing', len: 36, drop: 5, surface: 'rock' },
    { type: 'flat', len: 30, surface: 'rock', at: 'cp1' },
    ...draw('db1', 16, 28),
    { type: 'flat', len: 30, surface: 'asphalt' },
    { type: 'loop', radius: 4, surface: 'asphalt', at: 'loop1' },
    { type: 'flat', len: 20, surface: 'asphalt' },
    ...g2.pieces.map((p, i) => i ? p : { ...p, at: 'g' }),
    { type: 'flat', len: 20 },
    { type: 'hill', len: 60, height: 6, at: 'd1' },
    { type: 'hill', len: 40, height: -2 },
    { type: 'hill', len: 60, height: 7, at: 'd2' },
    { type: 'flat', len: 20, surface: 'asphalt', at: 'b2' },
    ...jump('k3', 2, 50, 3, 0, 8, 'lava'),
    { type: 'flat', len: 20 },
    { type: 'flat', len: 30, surface: 'rock', at: 'cp2' },
    { type: 'flat', len: 12, surface: 'rock', at: 'br2' },
    { type: 'gap', len: 20 },
    { type: 'flat', len: 16, surface: 'rock' },
    ...draw('db2', 14, 28),
    ...lift('e2', 6, 5),
    { type: 'flat', len: 30, surface: 'rock' },
    ...piston('p2', 4),
    { type: 'flat', len: 20, surface: 'rock', at: 'b4' },
    ...jump('k4', 3, 18, 5, 0, 10, 'lava'),
    { type: 'flat', len: 30 },
    { type: 'hill', len: 50, height: 5 },
    { type: 'flat', len: 30, surface: 'asphalt', at: 'b3' },
    { type: 'flat', len: 20, surface: 'asphalt' },
    ...jump('k5', 2.2, 62, 4, 0, 8, 'lava'),
    { type: 'flat', len: 100, surface: 'asphalt' },
  ], m => ({
    objects: [
      { type: 'boost', x: m.b1 + 2, len: 14, accel: 15, maxSpeed: 31 },
      { type: 'piston', x: m.p1 },
      { type: 'elevator', x: m.e1, w: 6 },
      bridgeAt(m, 'db1', 16, 28, 1.6, 6),
      g2.gate(m.g),
      { type: 'boost', x: m.b2 + 2, len: 16, accel: 16, maxSpeed: 33 },
      { type: 'bridge', x: m.br2 + 12, len: 20, delay: 0.5 },
      bridgeAt(m, 'db2', 14, 28, 1.6, 6),
      { type: 'elevator', x: m.e2, w: 6 },
      { type: 'piston', x: m.p2 },
      { type: 'boost', x: m.b3 + 2, len: 22, accel: 18, maxSpeed: 38 },
      { type: 'boost', x: m.b4 + 4, len: 16, accel: 15, maxSpeed: 28 },
    ],
    coins: [
      { row: { x: 50, len: 40, count: 5, h: 1 } },
      ...arcCoins(m.k1, 8, 40, 4.5),
      { x: m.p1 + 2, h: 6 },
      { x: m.e1 + 3, h: 7 },
      { x: m.db1 + 8, h: 3 },
      { x: m.loop1 + 4, h: 7.5 }, { x: m.loop1 + 4, h: 4 },
      ...arcCoins(m.g + 130, 10, g2.gap, 5),
      { x: m.d1 + 35, h: 8 }, { x: m.d2 + 35, h: 8 },
      ...arcCoins(m.k3, 8, 50, 5.5),
      { row: { x: m.br2 + 6, len: 40, count: 5, h: 1.2 } },
      { x: m.e2 + 3, h: 7 },
      { x: m.p2 + 2, h: 6 },
      ...arcCoins(m.k4, 10, 18, 4.5),
      ...arcCoins(m.k5, 8, 62, 7),
    ],
    checkpoints: [m.cp1, m.cp2],
  })),
];

// Big climbs that need an upgrade (levels/gates.js), inserted before each level's final straight:
// level id → [need, level, surface?].
const CLIMBS = {
  '2-4': ['engine', 2],
  '2-7': ['engine', 2],
};
// Cliffs that need the suspension upgrade: level.
const CLIFFS = {
  '2-2': 1,
  '2-5': 2,
};
// Rope bridges (levels/gates.js withRope): level id → [x, length].
const ROPES = {
  '2-3': [378.4, 30],
  '2-6': [530.8, 34],
  '2-8': [1274.3, 40],
};
// Bridges that are down only while their plate is pressed, and springs in front of walls: level id → [x, …].
const HOLDS = {
  '2-2': [581.5],
  '2-6': [149],
};
const SPRINGS = {
  '2-1': [367.5],
  '2-7': [403.5],
};
export const WORLD2 = RAW.map(l => withExtras(l, { climbs: CLIMBS, cliffs: CLIFFS, ropes: ROPES, holds: HOLDS, springs: SPRINGS }));
