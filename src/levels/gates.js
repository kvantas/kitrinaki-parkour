// Upgrade gates: track sections that the Κιτρινάκι can only pass with a given engine level.
//
// A gate is a speed jump: a long flat run-up (the car reaches its top speed, which only the
// engine upgrade raises: +5 % per level), a kicker and a pit. Jump length grows with v², so each
// engine level reaches ~1.5–2.5 m further on Earth. Slopes were tried and rejected: a slope only a
// little too steep can still be climbed with a run-up, so it does not really need the upgrade.
//
// GAPS[gravity][level] lies halfway between the longest gap the bot clears with level − 1 and the
// shortest it clears with `level` (tools/calgates.mjs, any mix of the other upgrades 0–5).
// tests/levels.test.js re-checks every gate in every level: passes with `level`, fails below it.
//
//   const g = jumpGate(2);            // or jumpGate(3, { gravity: 3.24 }) on the Moon
//   pieces.push(...g.pieces);         // starting at track x = X
//   objects.push(g.gate(X));          // the sign, with the zone the bot drives flat out in

import { SURFACES } from '../game/surfaces.js';

export const RUNUP = 130;
const KICKER = { len: 10, rise: 2.5 };

// Earth gate 4 is left out: its margin is only ±0.2 m. Calibrated on asphalt (Earth) and metal
// (Moon); any surface without rolling resistance (see surfaces.js) has the same top speed.
export const GAPS = {
  9.81: [null, 20.3, 22.8, 25.9],
  3.24: [null, 66.2, 72.8, 79.4, 86.4, 93.9],
};

// Pieces of a gate with an explicit gap (used by the calibration tool).
export function jumpPieces(gap, { gravity = 9.81, surface = gravity === 9.81 ? 'asphalt' : 'metal' } = {}) {
  if (SURFACES[surface].roll) throw new Error(`jump gate on ${surface}: soft ground lowers the top speed`);
  const landing = Math.round(20 * Math.sqrt(9.81 / gravity));
  return [
    { type: 'flat', len: RUNUP, surface },
    { type: 'kicker', ...KICKER, surface },
    { type: 'gap', len: gap },
    { type: 'landing', len: landing, drop: KICKER.rise, surface },
    { type: 'flat', len: 10, surface },
  ];
}

// → { pieces, len, gate(x) } for an engine-`level` gate.
export function jumpGate(level, opts = {}) {
  const gap = GAPS[opts.gravity ?? 9.81]?.[level];
  if (!gap) throw new Error(`no calibrated jump gate for level ${level}, gravity ${opts.gravity}`);
  const pieces = jumpPieces(gap, opts), len = pieces.reduce((s, p) => s + p.len, 0);
  return { pieces, len, gap, gate: x => ({ type: 'gate', x, need: 'engine', level, len: len - 10 }) };
}
