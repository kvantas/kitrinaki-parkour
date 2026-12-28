// Calibrates drop gates (levels/gates.js DROPS.heights). Usage: node tools/caldrops.mjs
// For each cliff height the bot drives the gate with the Κιτρινάκι (landing limit off, the other
// upgrades at every level 0–5) and records the hardest landing. A height for suspension `level`
// must land every sample below the limit of `level` and above the limit of `level − 1`.
import { Run, STEP } from '../src/game/run.js';
import { CARS, LANDING } from '../src/cars/specs.js';
import { applyUpgrades, MAX_LEVEL } from '../src/cars/upgrades.js';
import { botInput } from '../src/game/bot.js';
import { dropPieces, DROPS, LIFT_W } from '../src/levels/gates.js';

const limit = s => LANDING.base + LANDING.perLevel * s;

function landing(height, up) {
  const def = {
    id: 'cal', start: { x: 0, y: 0 }, killY: -20, targetTime: 60,
    pieces: [{ type: 'flat', len: 40 }, ...dropPieces(height), { type: 'flat', len: 30 }],
    objects: [{ type: 'elevator', x: 40, w: LIFT_W, speed: DROPS.liftSpeed }],
  };
  const run = new Run(def, { ...applyUpgrades(CARS.kitrinaki, up), maxLanding: Infinity });
  const end = 40 + LIFT_W + DROPS.deck + 50;
  while (run.state === 'playing' && run.time < 60 && run.car.chassis.x < end) {
    const i = botInput(run); run.setInput(i.gas, i.brake); run.fixedUpdate(STEP);
  }
  return run.car.chassis.x >= end ? run.car.hardest : NaN;
}

const samples = [];
for (let o = 0; o <= MAX_LEVEL; o++) samples.push({ engine: o, grip: o, air: o }, { engine: o, grip: 5 - o, air: o });

for (let level = 1; level <= MAX_LEVEL; level++) {
  const lo = limit(level - 1), hi = limit(level), mid = (lo + hi) / 2;
  let h = mid * mid / (2 * 9.81);
  // one correction: shift the height so the mean landing speed sits halfway between the limits
  for (let k = 0; k < 2; k++) {
    const v = samples.map(up => landing(h, { ...up, suspension: level }));
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    if (k === 1) {
      const min = Math.min(...v), max = Math.max(...v);
      console.log(`level ${level}: height ${h.toFixed(1)} m → landing ${min.toFixed(2)}–${max.toFixed(2)} m/s, limits ${lo}–${hi} (margins ${(min - lo).toFixed(2)} / ${(hi - max).toFixed(2)})`);
    } else h = h * (mid / mean) ** 2;
  }
}
