// Calibrates the climb gates of src/levels/gates.js (CLIMBS). Usage: node tools/calclimbs.mjs <surface> <stat> <length> <run-up m/s>
// e.g. asphalt engine 50 4.5 / ice grip 80 2.5. For each level it finds the steepest climb the bot gets up
// from a standstill, and with the given run-up speed (the most a car gets on the lift deck before the climb),
// with the other upgrades at 0, 3 and 5, and prints the halfway angle for each gate level.
import { Run, STEP } from '../src/game/run.js';
import { CARS } from '../src/cars/specs.js';
import { applyUpgrades } from '../src/cars/upgrades.js';
import { botInput } from '../src/game/bot.js';
const [surface, stat, S, vfail] = [process.argv[2], process.argv[3], Number(process.argv[4]), Number(process.argv[5])];
function climbs(deg, up, v0) {
  const rise = S * Math.sin(deg * Math.PI / 180), len = S * Math.cos(deg * Math.PI / 180);
  const def = { start: { x: 0, y: 0 }, killY: -40, pieces: [{ type: 'flat', len: 4.6, surface }, { type: 'slope', len, rise, surface }, { type: 'flat', len: 30, surface }], targetTime: 99 };
  const run = new Run(def, applyUpgrades(CARS.kitrinaki, up));
  for (const b of run.car.bodies) b.vx = v0;
  for (const w of run.car.wheels) w.body.w = -v0 / w.radius;
  let back = 0;
  while (run.state === 'playing' && run.time < 90) {
    const i = botInput(run); run.setInput(i.gas, i.brake); run.fixedUpdate(STEP);
    if (run.car.forwardSpeed < -0.5 && run.car.chassis.x > 6) { if ((back += STEP) > 0.5) return false; } else back = 0;
  }
  return run.state === 'finished';
}
function maxAngle(up, v0, lo, hi) { while (hi - lo > 0.05) { const m = (lo + hi) / 2; if (climbs(m, up, v0)) lo = m; else hi = m; } return lo; }
const [lo, hi] = surface === 'ice' ? [4, 20] : surface === 'snow' ? [10, 40] : [15, 50];
const all = k => ({ engine: k, grip: k, suspension: k, air: k });
const pass = [], fail = [];
for (let L = 0; L <= 5; L++) {
  const p = Math.min(...[0, 3, 5].map(k => maxAngle({ ...all(k), [stat]: L }, 0, lo, hi)));
  const f = Math.max(...[0, 3, 5].map(k => maxAngle({ ...all(k), [stat]: L }, vfail, lo, hi)));
  pass.push(p); fail.push(f);
  console.log(`${surface} ${stat} ${L}: from standstill ≥ ${p.toFixed(2)}°, with ${vfail} m/s run-up ≤ ${f.toFixed(2)}°`);
}
for (let L = 1; L <= 5; L++) console.log(`  gate ${L}: ${fail[L - 1].toFixed(2)} < ? < ${pass[L].toFixed(2)}  ${pass[L] > fail[L - 1] ? `→ ${((pass[L] + fail[L - 1]) / 2).toFixed(2)}° (±${((pass[L] - fail[L - 1]) / 2).toFixed(2)})` : '✗ none'}`);
