// Upgrade gates: track sections that the Κιτρινάκι can only pass with a given engine level.
//
// A gate is a speed jump: a long flat run-up (the car reaches its top speed, which only the
// engine upgrade raises: +6 % per level), a kicker and a pit. Jump length grows with v², so each
// engine level reaches ~2 m further on Earth. Slopes were tried and rejected: a slope only a
// little too steep can still be climbed with a run-up, so it does not really need the upgrade.
//
// The jump is a little chaotic: how the suspension meets the kicker changes its length. A short
// steep kicker (10 m, 2.5 m high) scattered it by ±1 m, as much as one engine level; the long gentle
// Earth kicker (20 m, 3 m high) scatters it by ~0.3 m.
//
// GAPS[gravity][level] lies halfway between the longest gap the bot clears with level − 1 and the
// shortest it clears with `level` (tools/calgates.mjs: the other upgrades at every level 0–5, from
// a standing start and after a flight of stairs). tests/levels.test.js re-checks every gate in
// every level: passes with `level`, fails below it.
//
//   const g = jumpGate(2);            // or jumpGate(3, { gravity: 3.24 }) on the Moon
//   pieces.push(...g.pieces);         // starting at track x = X
//   objects.push(g.gate(X));          // the sign, with the zone the bot drives flat out in

import { SURFACES } from '../game/surfaces.js';
import { TARGET_TIMES, BRIDGE_SPEEDS } from './tuned.js';

export const TEMPLATES = {
  9.81: { runup: 125, kicker: { len: 20, rise: 3 }, landing: { len: 23, drop: 3 } },
  3.24: { runup: 130, kicker: { len: 10, rise: 2.5 }, landing: { len: 35, drop: 2.5 } },
};

// Margins (m) on Earth: ±0.7 … ±0.9 (asphalt and rock). Moon: ±2.5 … ±3.7.
export const GAPS = {
  9.81: [null, 15.85, 17.85, 19.8, 22, 24.1],
  3.24: [null, 66.8, 75, 82.8, 91.7, 100],
};

// Total length of each gate. When a gate is recalibrated the run-up gives or takes the difference,
// so levels built on a gate keep every later x position.
const SPAN = {
  9.81: [null, 190.3, 192.8, 195.9, 200, 202.1],
  3.24: [null, 251.2, 257.8, 264.4, 271.4, 278.9],
};

const template = gravity => {
  const t = TEMPLATES[gravity];
  if (!t) throw new Error(`no jump gate template for gravity ${gravity}`);
  return t;
};

// Pieces of a gate with an explicit gap (used by the calibration tool).
export function jumpPieces(gap, { gravity = 9.81, surface = gravity === 9.81 ? 'asphalt' : 'metal', runup } = {}) {
  if (SURFACES[surface].roll) throw new Error(`jump gate on ${surface}: soft ground lowers the top speed`);
  const t = template(gravity);
  return [
    { type: 'flat', len: Math.round((runup ?? t.runup) * 100) / 100, surface },
    { type: 'kicker', ...t.kicker, surface },
    { type: 'gap', len: gap },
    { type: 'landing', ...t.landing, surface },
    { type: 'flat', len: 10, surface },
  ];
}

// → { pieces, len, gap, gate(x) } for an engine-`level` gate. `span`: the total length, when it has to fit an
// older gate's place.
export function jumpGate(level, opts = {}) {
  const gravity = opts.gravity ?? 9.81, gap = GAPS[gravity]?.[level];
  if (!gap) throw new Error(`no calibrated jump gate for level ${level}, gravity ${gravity}`);
  const t = template(gravity), span = opts.span ?? SPAN[gravity][level];
  const runup = span - gap - t.kicker.len - t.landing.len - 10;
  const pieces = jumpPieces(gap, { ...opts, runup }), len = pieces.reduce((s, p) => s + p.len, 0);
  return { pieces, len, gap, gate: x => ({ type: 'gate', kind: 'jump', x, need: 'engine', level, len: len - 10 }) };
}

// ── Climb gates ──────────────────────────────────────────────────────────────────────────────
// A big straight climb that only an engine (asphalt: torque decides) or tyre (ice: friction decides)
// upgrade gets the Κιτρινάκι up, then a long downhill back. A run-up would carry a weaker car up a
// climb only a little too steep for it, so the climb starts at the top of a narrow lift with a 3 m
// drop behind it: the only run-up is the lift platform, ~1.7 m (4.5 m/s on asphalt, 2.5 m/s on ice). ANGLES lie halfway between the steepest climb `level − 1` gets up with
// that run-up and the steepest `level` gets up from a standstill (tools/calclimbs.mjs, the other
// upgrades at 0, 3 and 5). Margins: engine ±1.0°, tyres ±0.14° (ice friction has no scatter). Past engine 2 the
// tyres decide on asphalt too, so the later worlds climb on their own kind of ice (`surface`: oil, glass).
export const CLIMBS = {
  engine: { surface: 'asphalt', length: 50, angles: [null, 29.9, 32.5] },
  grip: { surface: 'ice', length: 80, angles: [null, 8.95, 9.48, 9.98, 10.48, 10.98] },
};
export const LIFT_W = 4.5; // fits the longest car (the Τέρας, 4.1 m over its wheels), little room to spare

// Pieces of a climb with an explicit angle (used by the calibration tool and climbGate).
export function climbPieces(need, angle, { liftRise = 3, down = true, surface = CLIMBS[need].surface } = {}) {
  const c = CLIMBS[need], a = angle * Math.PI / 180;
  const rise = Math.round(c.length * Math.sin(a) * 100) / 100, run = Math.round(c.length * Math.cos(a) * 100) / 100;
  const top = { ice: 'snow', glass: 'rock' }[surface] ?? 'asphalt';
  return [
    { type: 'gap', len: LIFT_W, rise: liftRise },
    { type: 'slope', len: run, rise, surface },
    { type: 'flat', len: 12, surface: top },
    ...(down ? [{ type: 'landing', len: Math.round(rise * 2.6), drop: rise + liftRise, surface: top }, { type: 'flat', len: 10 }] : []),
  ];
}

// → { pieces, len, objects(x) } for a climb needing `need` ('engine' | 'grip') at `level`. Put the
// pieces where the track reaches x (the lift pit starts there, so the ground before it must be at
// least ~20 m of flat for the car to stop on) and the objects into the level: the lift, and the
// sign 12 m before it.
export function climbGate(need, level, opts = {}) {
  const angle = CLIMBS[need]?.angles[level];
  if (!angle) throw new Error(`no calibrated ${need} climb for level ${level}`);
  const pieces = climbPieces(need, angle, opts), len = pieces.reduce((s, p) => s + p.len, 0);
  const zone = LIFT_W + pieces[1].len + 12, surface = pieces[1].surface;
  return {
    pieces, len, angle,
    coins: x => [0.25, 0.5, 0.75].map(f => ({ x: x + LIFT_W + pieces[1].len * f, h: 1.2 })).concat({ x: x + LIFT_W + pieces[1].len + 6, h: 1.5 }),
    objects: x => [
      { type: 'gate', kind: 'climb', x: x - 12, need, level, len: zone + 12, watch: x + LIFT_W },
      // a slippery deck under a slippery climb, or the car would gather speed on grippy metal first
      { type: 'elevator', x, w: LIFT_W, surface: need === 'grip' ? surface : 'metal' },
    ],
  };
}

// ── Drop gates ───────────────────────────────────────────────────────────────────────────────
// A tall lift up onto a short deck, then a sheer cliff back down to the same level: landing on flat
// ground after falling h metres hits at √(2gh) whatever the car does, and a car explodes above its
// maxLanding (cars/specs.js LANDING: 15 m/s + 1.5 per suspension level). HEIGHTS[level] is calibrated
// by tools/caldrops.mjs so `level` lands below its limit and `level − 1` above it.
export const DROPS = { deck: 16, floor: 60, liftSpeed: 4, heights: [null, 13, 15.7, 18.6, 21.7, 25.1] };

export function dropPieces(height) {
  return [
    { type: 'gap', len: LIFT_W, rise: height },
    { type: 'flat', len: DROPS.deck, surface: 'asphalt' },
    { type: 'drop', height, len: 0 },
    { type: 'flat', len: DROPS.floor },
  ];
}

// → { pieces, len, objects(x), coins(x) } for a drop needing suspension `level`, like climbGate.
export function dropGate(level) {
  const height = DROPS.heights[level];
  if (!height) throw new Error(`no calibrated drop for suspension level ${level}`);
  const pieces = dropPieces(height), len = pieces.reduce((s, p) => s + p.len, 0);
  const cliff = LIFT_W + DROPS.deck;
  return {
    pieces, len, height,
    objects: x => [
      { type: 'gate', kind: 'drop', x: x - 12, need: 'suspension', level, len: cliff + 50 + 12, watch: x + LIFT_W },
      { type: 'elevator', x, w: LIFT_W, speed: DROPS.liftSpeed },
    ],
    // two on the deck, two on the way down
    coins: x => [{ x: x + LIFT_W + 5, h: 1.2 }, { x: x + LIFT_W + 10, h: 1.2 }, { x: x + cliff + 5, h: 6 }, { x: x + cliff + 10, h: 3 }],
  };
}

const pieceLen = p => (p.type === 'loop' ? (p.len ?? 4) : p.len);

const round1 = v => Math.round(v * 10) / 10;

// A level with something inserted at x = at: a flat that contains `at` is split there. Everything past
// it (coins, objects, checkpoints, finishX) moves on by the inserted length. `extra(x)` → { coins,
// objects } of the insertion, x = where its pieces start; coins are added while the level has ≤ 60.
function insertAt(def, at, pieces, extra) {
  const add = pieces.reduce((s, p) => s + p.len, 0), before = [], after = [];
  let x = def.start.x;
  for (const p of def.pieces) {
    const end = x + pieceLen(p);
    if (end <= at && !after.length) before.push(p);
    else if (x >= at) after.push(p);
    else if (p.type === 'flat') { before.push({ ...p, len: at - x }); after.push({ ...p, len: end - at }); }
    else throw new Error(`${def.id}: x = ${at} is inside a ${p.type}, not a flat`);
    x = end;
  }
  const move = v => (v > at ? round1(v + add) : v);
  const coins = (def.coins ?? []).map(c => (c.row ? { row: { ...c.row, x: move(c.row.x) } } : { ...c, x: move(c.x) }));
  const room = 60 - coins.reduce((n, c) => n + (c.row ? c.row.count : 1), 0); // levels keep ≤ 60 coins
  const own = extra(at);
  coins.push(...own.coins.map(c => ({ ...c, x: round1(c.x) })).slice(0, Math.max(0, room)));
  const objects = (def.objects ?? []).map(o => ({ ...o, x: move(o.x), ...(o.button !== undefined ? { button: move(o.button) } : {}), ...(o.watch !== undefined ? { watch: move(o.watch) } : {}) }));
  return {
    ...def, pieces: [...before, ...pieces, ...after],
    coins, objects: [...objects, ...own.objects],
    checkpoints: (def.checkpoints ?? []).map(move),
    ...(def.finishX !== undefined ? { finishX: move(def.finishX) } : {}),
  };
}

// A gate (climbGate / dropGate) before the level's final straight: 60 m of flat to stop on before the
// lift, then the gate's pieces, so the end of the level is unchanged.
export function withGate(def, g) {
  const last = def.pieces.length - 1, runup = 60;
  if (def.pieces[last].type !== 'flat') throw new Error(`${def.id}: withGate needs a final flat`);
  const at = def.start.x + def.pieces.slice(0, last).reduce((s, p) => s + pieceLen(p), 0);
  return insertAt(def, at, [{ type: 'flat', len: runup }, ...g.pieces], x => ({ coins: g.coins(x + runup), objects: g.objects(x + runup) }));
}

export const withClimb = (def, need, level, surface) => withGate(def, climbGate(need, level, { surface }));
export const withDrop = (def, level) => withGate(def, dropGate(level));

// ── Rope bridges ─────────────────────────────────────────────────────────────────────────────
// A ramp up to a swaying bridge (game/ropebridge.js) and another at its far end: the car leaves the
// ground at both. Weak gravity makes long jumps, so there the ramps are lower.
export function ropePieces(len, gravity = 9.81) {
  // The way out is steeper: the car has lost speed on the timbers by then.
  const [up, out] = gravity < 5 ? [0.4, 0.5] : [0.8, 1.1];
  return [{ type: 'kicker', len: 8, rise: up }, { type: 'gap', len }, { type: 'kicker', len: 6, rise: out }, { type: 'landing', len: 18, drop: up + out }];
}

// A level with a rope bridge of `len` m on the flat at x = at (its ramp starts there).
export const withRope = (def, at, len) => insertAt(def, at, ropePieces(len, def.gravity), x => ({
  objects: [{ type: 'rope', x: x + 8, len }],
  coins: [{ x: x + 8 + len * 0.12, h: 0.7 }, { x: x + 8 + len * 0.88, h: 0.7 }, { x: x + 8 + len + 10, h: 1.8 }],
}));

// ── Hold bridges and springs ─────────────────────────────────────────────────────────────────
// How hard the contraptions of a world are. Each number is for a Κιτρινάκι with the upgrades a player has there
// (`level` of each, tools/checkworld.mjs BOT_UPGRADES), and leaves it less room from world to world:
//   hold     slack on the time it needs from the plate of a hold bridge to its deck
//   slowest  a car that crosses a collapsing bridge at this share of the bot's speed (tuned.js) just makes it;
//            delay: s the planks hold after the first touch
//   sag, strength   rope bridges (game/ropebridge.js)
export const HARD = [null,
  { level: 0, hold: 1.7, slowest: 0.6, delay: 0.5, sag: 0.11, strength: 7.5 },
  { level: 1, hold: 1.6, slowest: 0.68, delay: 0.46, sag: 0.12, strength: 6.8 },
  { level: 2, hold: 1.5, slowest: 0.75, delay: 0.42, sag: 0.125, strength: 6.2 },
  { level: 3, hold: 1.4, slowest: 0.8, delay: 0.39, sag: 0.13, strength: 5.7 },
  { level: 4, hold: 1.3, slowest: 0.86, delay: 0.36, sag: 0.135, strength: 5.3 },
  { level: 5, hold: 1.2, slowest: 0.88, delay: 0.33, sag: 0.14, strength: 4.9 },
];
const worldNo = def => Number(def.id[0]);

// Plate, then a run of `far` m to a pit whose deck is only down while the plate is pressed.
const PLATE = 5;
export const withHold = (def, at) => {
  const w = worldNo(def), { level, hold } = HARD[w], g = def.gravity ?? 9.81, len = 9 + w, far = 7 + w / 2, room = 22;
  // From a standstill in the middle of the plate: s from leaving it to reaching the pit.
  const a = 0.8 * Math.min(4.7 * (1 + 0.1 * level), 0.8 * g), leave = PLATE / 2 + 1, t = d => Math.sqrt(2 * d / a);
  const before = room + PLATE + far;
  return insertAt(def, at, [{ type: 'flat', len: before }, { type: 'gap', len }, { type: 'flat', len: 24 }], x => ({
    objects: [{ type: 'hold', x: x + before, len, button: x + room + PLATE / 2, plate: PLATE, hold: round1(hold * (t(PLATE / 2 + far) - t(leave))) }],
    coins: [{ x: x + before + len * 0.3, h: 1.2 }, { x: x + before + len * 0.7, h: 1.2 }],
  }));
};

// A spring pad and a wall only it gets a car over: too slow falls short, too fast flies into the wall.
export const withSpring = (def, at) => {
  const w = worldNo(def), k = Math.sqrt((def.gravity ?? 9.81) / 9.81), height = 2.2 + 0.15 * w, top = 3;
  const rise = Math.round(7 / k), lead = 17 + rise;   // m from the pad to the wall: weak gravity lifts the car more slowly
  const speed = round1(k * Math.sqrt(2 * 9.81 * (height + 2.8)));
  return insertAt(def, at, [{ type: 'flat', len: lead }, { type: 'drop', height: -height, len: 0 }, { type: 'flat', len: top, surface: 'rock' }, { type: 'drop', height, len: 0 }, { type: 'flat', len: Math.round(40 / k) }], x => ({
    objects: [{ type: 'spring', x: x + lead - rise - 2, len: 2, speed }],
    coins: [{ x: x + lead - rise / 2, h: height + 1.8 }, { x: x + lead + top / 2, h: 2.8 }, { x: x + lead + top + 4, h: height + 1.8 }],
  }));
};

// How a crumbling bridge of `len` m falls in a world where the car crosses it at `speed` m/s: the last plank
// goes when a car at `slowest` of that speed is just off it (AXLES: its rear wheel is 2 m behind; a plank that has let go
// still carries the wheel for GRACE s).
const AXLES = 2, GRACE = 0.12;
export function collapse(world, len, speed) {
  const { slowest, delay } = HARD[world];
  return { delay, fall: round1(len / Math.max(0.05, (len + AXLES) / (slowest * speed) - delay - GRACE)) };
}

// The bridges of a level set to its world. A drawbridge comes out so slowly that a car has to brake for it.
const SLOW_BRIDGE = 5.5; // m/s from the button to the pit that would just make it
export function tuned(def) {
  const { sag, strength } = HARD[worldNo(def)], speeds = BRIDGE_SPEEDS[def.id] ?? [];
  let bridge = 0;
  const objects = (def.objects ?? []).map(o => {
    if (o.type === 'drawbridge') {
      // A button right at the pit: the plate runs out just ahead of a car that follows it slowly.
      const time = o.x - o.button < 10 ? 1.2 : round1(Math.min(5, Math.max(2.5, (o.x - o.button) / SLOW_BRIDGE)));
      // One that slides back stays out long enough to drive off from a standstill at the edge (3 m/s²).
      return { ...o, time, ...(o.open && { open: round1(Math.max(o.open, 1.2 * Math.sqrt(2 * (o.len + 6) / 3) + 1)) }) };
    }
    if (o.type === 'rope') return { ...o, sag: round1(Math.min(5.5, o.len * sag)), strength };
    if (o.type === 'bridge') return { ...o, ...collapse(worldNo(def), o.len, speeds[bridge++] ?? 15) };
    return o;
  });
  return { ...def, objects, targetTime: TARGET_TIMES[def.id] ?? 100 };
}

// Everything a world adds to its hand-made levels. Tables by level id: climbs [need, level, surface?],
// cliffs level, ropes [x, len] (x on the track with its climb or cliff), holds and springs [x, …] (x on the
// track with everything before; put in from the right, so the numbers do not depend on each other).
export function withExtras(def, { climbs = {}, cliffs = {}, ropes = {}, holds = {}, springs = {} }) {
  let out = def;
  if (climbs[def.id]) out = withClimb(out, ...climbs[def.id]);
  if (cliffs[def.id]) out = withDrop(out, cliffs[def.id]);
  if (ropes[def.id]) out = withRope(out, ...ropes[def.id]);
  const late = [...(holds[def.id] ?? []).map(x => [x, withHold]), ...(springs[def.id] ?? []).map(x => [x, withSpring])];
  for (const [x, add] of late.sort((a, b) => b[0] - a[0])) out = add(out, x);
  return tuned(out);
}
