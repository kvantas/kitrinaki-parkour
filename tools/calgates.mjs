// Calibrates the jump gates of src/levels/gates.js. Usage: node tools/calgates.mjs [gravity] [surface]
// For engine levels 0..5 it finds the longest gap the bot clears, with the other upgrades at 0, at 5
// and equal to the engine level, and prints the halfway gap for each gate level.
import { Run, STEP } from '../src/game/run.js';
import { CARS } from '../src/cars/specs.js';
import { applyUpgrades } from '../src/cars/upgrades.js';
import { botInput } from '../src/game/bot.js';
import { jumpPieces } from '../src/levels/gates.js';

const gravity = Number(process.argv[2] ?? 9.81), surface = process.argv[3] ?? 'asphalt';

function clears(gap, up) {
  const pieces = jumpPieces(gap, { gravity, surface });
  const len = pieces.reduce((s, p) => s + p.len, 0);
  const def = { start: { x: 0, y: 0 }, killY: -30, gravity, pieces: [{ type: 'flat', len: 10, surface }, ...pieces, { type: 'flat', len: 30, surface }],
    objects: [{ type: 'gate', x: 0, need: 'engine', level: 1, len: len + 10 }], targetTime: 99 };
  const run = new Run(def, applyUpgrades(CARS.kitrinaki, up));
  while (run.state === 'playing' && run.time < 90) { const i = botInput(run); run.setInput(i.gas, i.brake); run.fixedUpdate(STEP); }
  return run.state === 'finished';
}

function longest(up) {
  let lo = 2, hi = 200;
  while (hi - lo > 0.05) { const m = (lo + hi) / 2; if (clears(m, up)) lo = m; else hi = m; }
  return lo;
}

const all = v => ({ engine: v, grip: v, suspension: v, air: v });
const rows = [];
for (let L = 0; L <= 5; L++) {
  const t = [all(0), all(5), all(L)].map(u => longest({ ...u, engine: L }));
  rows.push({ min: Math.min(...t), max: Math.max(...t) });
  console.log(`engine ${L}: longest gap ${t.map(v => v.toFixed(2)).join(' / ')}`);
}
for (let L = 1; L <= 5; L++) {
  const lo = rows[L - 1].max, hi = rows[L].min;
  console.log(`gate ${L}: fails ≤ ${lo.toFixed(2)}, passes ≥ ${hi.toFixed(2)} → ${((lo + hi) / 2).toFixed(1)}${hi <= lo ? '  ✗ no margin' : ''}`);
}
