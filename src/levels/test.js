// Developer test levels, one per mechanic. Reachable with ?level=t-ice etc., but not listed in the
// menus (they are in LEVELS, not LEVEL_LIST). Format: see world1.js; objects: see game/objects.js.

import { jumpGate, climbGate, dropGate, ropePieces } from './gates.js';

const base = { start: { x: 0, y: 0 }, killY: -20, checkpoints: [] };

export const TEST_LEVELS = [
  {
    ...base, id: 't-surfaces', name: 'Δοκιμή: επιφάνειες', targetTime: 25,
    pieces: [
      { type: 'flat', len: 40 },
      { type: 'hill', len: 30, height: 1.5 },
      { type: 'flat', len: 20, surface: 'sand' },
      { type: 'hill', len: 30, height: 1.5, surface: 'sand' },
      { type: 'flat', len: 20, surface: 'snow' },
      { type: 'hill', len: 30, height: 1.5, surface: 'snow' },
      { type: 'flat', len: 30, surface: 'ice' },
      { type: 'hill', len: 30, height: 0.8, surface: 'ice' },
      { type: 'flat', len: 20, surface: 'asphalt' },
      { type: 'hill', len: 30, height: 1.5, surface: 'asphalt' },
      { type: 'flat', len: 30, surface: 'asphalt' },
    ],
    coins: [{ row: { x: 50, len: 20, count: 3, h: 1 } }, { row: { x: 190, len: 20, count: 3, h: 1 } }],
  },
  {
    ...base, id: 't-ice', name: 'Δοκιμή: πάγος', targetTime: 22, surface: 'ice',
    pieces: [
      { type: 'flat', len: 40, surface: 'grass' },
      { type: 'flat', len: 60 },
      { type: 'hill', len: 40, height: 0.8 },
      { type: 'flat', len: 40 },
      { type: 'bumps', len: 30, height: 0.2, count: 6 },
      { type: 'flat', len: 70, surface: 'grass' },
    ],
    coins: [{ row: { x: 60, len: 30, count: 4, h: 1 } }, { row: { x: 150, len: 20, count: 3, h: 1 } }],
  },
  {
    ...base, id: 't-sand', name: 'Δοκιμή: άμμος', targetTime: 24, surface: 'sand',
    pieces: [
      { type: 'flat', len: 40, surface: 'grass' },
      { type: 'flat', len: 50 },
      { type: 'hill', len: 30, height: 1.5 },
      { type: 'flat', len: 30 },
      { type: 'hill', len: 40, height: 2.5 },
      { type: 'bumps', len: 30, height: 0.25, count: 8 },
      { type: 'flat', len: 70, surface: 'grass' },
    ],
    coins: [{ row: { x: 60, len: 30, count: 4, h: 1 } }, { x: 150, h: 3 }],
  },
  {
    ...base, id: 't-lava', name: 'Δοκιμή: λάβα', targetTime: 21, surface: 'rock',
    pieces: [
      { type: 'flat', len: 40 },
      { type: 'kicker', len: 8, rise: 1.2 },
      { type: 'lava', len: 6 },
      { type: 'landing', len: 14, drop: 1.2 },
      { type: 'flat', len: 30 },
      { type: 'kicker', len: 8, rise: 1.5 },
      { type: 'lava', len: 9 },
      { type: 'landing', len: 16, drop: 1.5 },
      { type: 'flat', len: 30 },
      { type: 'kicker', len: 8, rise: 1.5 },
      { type: 'lava', len: 7, depth: 2.5 },
      { type: 'landing', len: 16, drop: 1.5 },
      { type: 'flat', len: 70 },
    ],
    coins: [{ x: 51, h: 2.5 }, { x: 97, h: 3 }, { x: 150, h: 3 }],
  },
  {
    ...base, id: 't-moon', name: 'Δοκιμή: Σελήνη', targetTime: 24, world: 5, surface: 'regolith', gravity: 1.62 * 2,
    pieces: [
      { type: 'flat', len: 40 },
      { type: 'hill', len: 40, height: 3 },
      { type: 'flat', len: 20 },
      { type: 'kicker', len: 8, rise: 1.2 },
      { type: 'gap', len: 14 },
      { type: 'landing', len: 14, drop: 1.2 },
      { type: 'flat', len: 30 },
      { type: 'bumps', len: 30, height: 0.4, count: 5 },
      { type: 'flat', len: 70 },
    ],
    coins: [{ row: { x: 60, len: 20, count: 3, h: 3 } }, { x: 140, h: 4 }],
  },
  {
    ...base, id: 't-platforms', name: 'Δοκιμή: πλατφόρμες', targetTime: 22, surface: 'rock',
    pieces: [
      { type: 'flat', len: 40 },
      { type: 'gap', len: 12 },
      { type: 'flat', len: 40 },
      { type: 'gap', len: 20, rise: 1 },
      { type: 'flat', len: 80 },
    ],
    objects: [
      { type: 'platform', x: 40, y: 0, w: 10, dx: 2, period: 8 },
      { type: 'platform', x: 92, y: 0, w: 20, dy: 1, period: 6, phase: 0.55 },
    ],
    coins: [{ x: 46, h: 1.2 }, { x: 102, h: 1.2 }, { x: 140, h: 1.2 }],
  },
  {
    ...base, id: 't-seesaw', name: 'Δοκιμή: τραμπάλες', targetTime: 24,
    pieces: [{ type: 'flat', len: 300 }],
    objects: [{ type: 'seesaw', x: 50 }, { type: 'seesaw', x: 110, len: 12, height: 1.5 }, { type: 'seesaw', x: 175, len: 10, height: 1 }],
    coins: [{ x: 55, h: 3 }, { x: 116, h: 3.5 }, { x: 180, h: 3 }],
  },
  {
    ...base, id: 't-bridge', name: 'Δοκιμή: γέφυρες', targetTime: 20, surface: 'rock',
    pieces: [
      { type: 'flat', len: 40 },
      { type: 'gap', len: 12 },
      { type: 'flat', len: 40 },
      { type: 'gap', len: 24 },
      { type: 'flat', len: 50 },
      { type: 'gap', len: 18 },
      { type: 'flat', len: 70 },
    ],
    objects: [
      { type: 'bridge', x: 40, len: 12 },
      { type: 'bridge', x: 92, len: 24, delay: 0.6 },
      { type: 'bridge', x: 166, len: 18, delay: 0.3 },
    ],
    coins: [{ x: 46, h: 1.2 }, { x: 104, h: 1.2 }, { x: 175, h: 1.2 }],
  },
  {
    ...base, id: 't-rope', name: 'Δοκιμή: κρεμαστές γέφυρες', targetTime: 30, killY: -25,
    pieces: [{ type: 'flat', len: 60 }, ...ropePieces(24), { type: 'flat', len: 50 }, ...ropePieces(44), { type: 'flat', len: 70 }],
    objects: [{ type: 'rope', x: 68, len: 24 }, { type: 'rope', x: 174, len: 44 }],
    coins: [{ x: 72, h: 0.7 }, { x: 180, h: 0.7 }],
  },
  {
    ...base, id: 't-boost', name: 'Δοκιμή: ενίσχυση', targetTime: 18,
    pieces: [
      { type: 'flat', len: 50 },
      { type: 'kicker', len: 8, rise: 1.5 },
      { type: 'gap', len: 26 },
      { type: 'landing', len: 20, drop: 1.5 },
      { type: 'flat', len: 40 },
      { type: 'kicker', len: 8, rise: 1.5 },
      { type: 'gap', len: 40 },
      { type: 'landing', len: 20, drop: 1.5 },
      { type: 'flat', len: 70 },
    ],
    objects: [
      { type: 'boost', x: 30, len: 12, accel: 14, maxSpeed: 30 },
      { type: 'boost', x: 126, len: 18, accel: 16, maxSpeed: 34 },
    ],
    coins: [{ x: 70, h: 3 }, { x: 175, h: 4 }],
  },
  {
    ...base, id: 't-springs', name: 'Δοκιμή: ελατήρια', targetTime: 17,
    pieces: [
      { type: 'flat', len: 54 },
      { type: 'gap', len: 8, rise: 2 },
      { type: 'flat', len: 44 },
      { type: 'gap', len: 8, rise: 2 },
      { type: 'flat', len: 80 },
    ],
    objects: [
      { type: 'spring', x: 40, speed: 10 },
      { type: 'spring', x: 92, speed: 9 },
    ],
    coins: [{ x: 52, h: 5.4 }, { x: 106, h: 3.5 }],
  },
  {
    ...base, id: 't-elevator', name: 'Δοκιμή: ασανσέρ', targetTime: 40,
    pieces: [
      { type: 'flat', len: 50 },
      { type: 'gap', len: 6, rise: 6 },
      { type: 'flat', len: 40 },
      { type: 'gap', len: 7, rise: 9 },
      { type: 'flat', len: 60 },
    ],
    objects: [{ type: 'elevator', x: 50 }, { type: 'elevator', x: 96, w: 7, speed: 3 }],
    coins: [{ x: 60, h: 1.2 }, { x: 110, h: 1.2 }],
  },
  {
    ...base, id: 't-piston', name: 'Δοκιμή: κουμπί εκτόξευσης', targetTime: 40,
    pieces: [
      { type: 'flat', len: 50 },
      { type: 'gap', len: 6.5, rise: 4 },
      { type: 'flat', len: 40 },
      { type: 'gap', len: 6.5, rise: 3 },
      { type: 'flat', len: 60 },
    ],
    objects: [{ type: 'piston', x: 50 }, { type: 'piston', x: 96.5, speed: 10 }],
    coins: [{ x: 52, h: 5 }, { x: 110, h: 1.2 }],
  },
  {
    ...base, id: 't-drawbridge', name: 'Δοκιμή: κινητή γέφυρα', targetTime: 30,
    pieces: [
      { type: 'flat', len: 60 },
      { type: 'gap', len: 10 },
      { type: 'flat', len: 80 },
      { type: 'gap', len: 14 },
      { type: 'flat', len: 60 },
    ],
    objects: [{ type: 'drawbridge', x: 60, len: 10, button: 40 }, { type: 'drawbridge', x: 150, len: 14, button: 120, time: 2, open: 4 }],
    coins: [{ x: 65, h: 1.2 }, { x: 157, h: 1.2 }],
  },
  // Upgrade gates (src/levels/gates.js): tests/levels.test.js checks `level` passes and `level − 1` fails.
  gateLevel('t-gate', 'Δοκιμή: πύλη μηχανής', 2),
  gateLevel('t-gate-moon', 'Δοκιμή: πύλη στο φεγγάρι', 3, { gravity: 3.24 }),
  climbLevel('t-climb', 'Δοκιμή: ανηφόρα μηχανής', 'engine', 2),
  climbLevel('t-climb-ice', 'Δοκιμή: ανηφόρα στον πάγο', 'grip', 2),
  climbLevel('t-drop', 'Δοκιμή: γκρεμός', 'suspension', 2),
];

function climbLevel(id, name, need, level) {
  const g = need === 'suspension' ? dropGate(level) : climbGate(need, level);
  return {
    ...base, id, name, targetTime: 60, killY: -10,
    pieces: [{ type: 'flat', len: 60 }, ...g.pieces, { type: 'flat', len: 40 }],
    objects: g.objects(60),
    coins: [{ x: 30, h: 1.2 }],
  };
}

function gateLevel(id, name, level, opts = {}) {
  const g = jumpGate(level, opts);
  return {
    ...base, id, name, targetTime: 40, gravity: opts.gravity,
    pieces: [{ type: 'flat', len: 20 }, ...g.pieces, { type: 'flat', len: 40 }],
    objects: [g.gate(10)],
    coins: [{ x: 60, h: 1.2 }],
  };
}

