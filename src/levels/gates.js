// Upgrade gates: track sections that the Κιτρινάκι can only pass with a given engine level.
//
// A gate is a speed jump: a long flat run-up (the car reaches its top speed, which only the
// engine upgrade raises: +5 % per level), a kicker and a pit. Jump length grows with v², so each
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

export const TEMPLATES = {
  9.81: { runup: 125, kicker: { len: 20, rise: 3 }, landing: { len: 23, drop: 3 } },
  3.24: { runup: 130, kicker: { len: 10, rise: 2.5 }, landing: { len: 35, drop: 2.5 } },
};

// Margins (m) on Earth: gate 1 ±0.6, gate 2 ±0.65, gate 3 ±0.45 (asphalt and rock). Moon: ±1.9 … ±3.5.
export const GAPS = {
  9.81: [null, 15.7, 17.35, 18.9],
  3.24: [null, 66.2, 72.8, 79.4, 86.4, 93.9],
};

// Total length of each gate. When a gate is recalibrated the run-up gives or takes the difference,
// so levels built on a gate keep every later x position.
const SPAN = {
  9.81: [null, 190.3, 192.8, 195.9],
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

// → { pieces, len, gap, gate(x) } for an engine-`level` gate.
export function jumpGate(level, opts = {}) {
  const gravity = opts.gravity ?? 9.81, gap = GAPS[gravity]?.[level];
  if (!gap) throw new Error(`no calibrated jump gate for level ${level}, gravity ${gravity}`);
  const t = template(gravity), span = SPAN[gravity][level];
  const runup = span - gap - t.kicker.len - t.landing.len - 10;
  const pieces = jumpPieces(gap, { ...opts, runup }), len = pieces.reduce((s, p) => s + p.len, 0);
  return { pieces, len, gap, gate: x => ({ type: 'gate', x, need: 'engine', level, len: len - 10 }) };
}
