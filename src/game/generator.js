// Seeded track generator: the same seed and preset always give the same track definition
// (format: see levels/world1.js). Pieces come from a small library that only uses shapes
// the hand-made levels use, and their difficulty grows with a number d in 0..1.
//
//   'rush'      Coin Rush and the lava chase: long (5 km), d rises with the distance, fuel cans every 120–200 m,
//               contraptions (RUSH), no finish line (finishX is far behind the end).
//   'challenge' Daily challenge: ~800 m, medium difficulty, finish line, coins.

import { mulberry32, between } from '../core/rng.js';

const PRESETS = {
  rush: { length: 5000, world: 2, coinGap: 4.5, d: x => Math.min(1, x / 2500) },
  challenge: { length: 800, world: null, coinGap: 3, d: x => 0.35 + 0.3 * (x / 800) },
};

const CALM = 36; // m of flat after a jump on the 'rush' track: a fast car lands far beyond it

const r1 = v => Math.round(v * 10) / 10;

// Coin shapes, positions relative to the start of the piece.
const row = (dx, len, h = 1) => ({ row: { dx, len, h } });
const arc = (dx, len, peak, n = 6) => Array.from({ length: n }, (_, i) => ({ dx: dx + len * i / (n - 1), h: r1(1.2 + peak * Math.sin(Math.PI * i / (n - 1))) }));

// Each entry: { from: lowest d it appears at, weight, make(rng, d) → { pieces, coins } }.
const LIBRARY = [
  { from: 0, weight: 3, make: (r, d) => { const len = r1(between(r, 30, 50) - 10 * d); return { pieces: [{ type: 'flat', len }], coins: [row(3, len - 6)] }; } },
  { from: 0, weight: 3, make: (r, d) => { const len = r1(between(r, 30, 42)); return { pieces: [{ type: 'hill', len, height: r1(between(r, 1, 1.6 + 1.2 * d)) }], coins: [row(3, len - 6, 1.2)] }; } },
  { from: 0.15, weight: 2, make: (r, d) => { const len = r1(between(r, 30, 40)); return { pieces: [{ type: 'hill', len, height: -r1(between(r, 1, 1.5 + d)) }], coins: [row(3, len - 6, 1)] }; } },
  { from: 0.1, weight: 2, make: (r, d) => { const len = r1(between(r, 24, 32)); return { pieces: [{ type: 'bumps', len, height: r1(0.15 + 0.1 * d + 0.05 * r()), count: 6 + Math.floor(r() * 3) }], coins: [row(3, len - 6, 1)] }; } },
  { from: 0, weight: 3, make: (r, d) => {
    const rise = 1.5, gap = r1(4 + 2 * d * r());
    return { pieces: [{ type: 'kicker', len: 8, rise }, { type: 'gap', len: gap }, { type: 'landing', len: 16, drop: rise }], coins: arc(2, 8 + gap + 4, 1.5 + d) };
  } },
  { from: 0.3, weight: 2, make: (r, d) => { const rise = r1(between(r, 1.5, 3)); return { pieces: [{ type: 'slope', len: 24, rise }, { type: 'flat', len: 6 }, { type: 'slope', len: 24, rise: -rise }], coins: [row(3, 48, 1.2)] }; } },
  { from: 0.5, weight: 2, make: (r, d) => { const len = r1(between(r, 44, 56)); return { pieces: [{ type: 'hill', len, height: r1(between(r, 2.5, 3.5)) }], coins: [row(3, len - 6, 1.2)] }; } },
  { from: 0.6, weight: 2, double: true, make: (r, d) => {
    const rise = 1.5, gap = r1(4 + 2 * d * r());
    return { pieces: [{ type: 'kicker', len: 8, rise }, { type: 'gap', len: gap }, { type: 'landing', len: 16, drop: rise }, { type: 'flat', len: 14 },
      { type: 'kicker', len: 8, rise }, { type: 'gap', len: gap }, { type: 'landing', len: 16, drop: rise }], coins: [...arc(2, gap + 12, 1.8), ...arc(2 + gap + 8 + 30, gap + 12, 1.8)] };
  } },
];

// Only on the 'rush' track: contraptions, which also need objects: [{ …definition, dx: from the start of the piece }].
const RUSH = [
  { from: 0.1, weight: 2, make: (r, d) => {   // boost pad and a long flight
    const rise = 1.6, gap = r1(8 + 6 * d);
    return { pieces: [{ type: 'flat', len: 26 }, { type: 'kicker', len: 9, rise }, { type: 'gap', len: gap }, { type: 'landing', len: 22, drop: rise }, { type: 'flat', len: 20 }],
      objects: [{ type: 'boost', dx: 8, len: 14, accel: 14, maxSpeed: 26 }], coins: [row(3, 20), ...arc(30, gap + 14, 2.6, 9)] };
  } },
  { from: 0.15, weight: 2, make: (r, d) => {   // crumbling bridge
    const len = r1(9 + 7 * d);
    return { pieces: [{ type: 'flat', len: 20 }, { type: 'gap', len }, { type: 'flat', len: 16 }], objects: [{ type: 'bridge', dx: 20, len, delay: 0.5, fall: r1(9 + 5 * d) }], coins: [row(3, 14), row(20, len, 1.2)] };
  } },
  { from: 0.25, weight: 2, make: (r, d) => {   // spring over a wall
    const height = r1(1.8 + 0.8 * d);
    return { pieces: [{ type: 'flat', len: 24 }, { type: 'drop', height: -height, len: 0 }, { type: 'flat', len: 3 }, { type: 'drop', height, len: 0 }, { type: 'flat', len: 42 }],
      objects: [{ type: 'spring', dx: 14, len: 2, speed: 11 }], coins: [row(2, 11), ...arc(17, 18, 3.2, 8), row(44, 20)] };
  } },
];

export function generateTrack(seed, preset = 'challenge') {
  const { length, world, coinGap, d: difficulty } = PRESETS[preset];
  const rng = mulberry32(seed);
  const pieces = [{ type: 'flat', len: 30 }];
  const coins = [], fuel = [], objects = [], library = preset === 'rush' ? [...LIBRARY.filter(p => !p.double), ...RUSH] : LIBRARY;
  let x = 30, sinceCan = 0, nextCan = between(rng, 120, 200);

  while (x < length) {
    if (preset === 'rush' && sinceCan >= nextCan) {
      pieces.push({ type: 'flat', len: 16 });
      fuel.push(x + 8);
      x += 16; sinceCan = 0; nextCan = between(rng, 120, 200);
      continue;
    }
    const d = difficulty(x);
    const options = library.filter(p => p.from <= d);
    let roll = rng() * options.reduce((s, p) => s + p.weight, 0);
    const entry = options.find(p => (roll -= p.weight) < 0) ?? options[0];
    const { pieces: add, coins: shapes, objects: things = [] } = entry.make(rng, d);
    for (const { dx, ...o } of things) objects.push({ ...o, x: r1(x + dx) });
    for (const s of shapes) {
      if (s.row) coins.push({ row: { x: r1(x + s.row.dx), len: s.row.len, count: Math.max(2, Math.round(s.row.len / coinGap)), h: s.row.h } });
      else coins.push({ x: r1(x + s.dx), h: s.h });
    }
    const len = add.reduce((s, p) => s + p.len, 0);
    pieces.push(...add);
    x += len; sinceCan += len;
    if (preset === 'rush' && add[add.length - 1].type === 'landing') { pieces.push({ type: 'flat', len: CALM }); x += CALM; sinceCan += CALM; }
  }
  pieces.push({ type: 'flat', len: 50 });

  return {
    id: `${preset}-${seed}`, name: preset === 'rush' ? 'Κυνήγι νομισμάτων' : 'Πρόκληση της ημέρας',
    world: world ?? 1 + (seed % 5), start: { x: 0, y: 0 }, killY: -20, checkpoints: [],
    pieces, coins, fuel, objects, finishX: preset === 'rush' ? x + 500 : undefined,
  };
}
