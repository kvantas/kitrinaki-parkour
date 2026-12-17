// Every car drives believably and can finish world 1; the cars differ the way the design table says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARS, CAR_LIST } from '../src/cars/specs.js';
import { applyUpgrades, carNumbers, upgradePrice, MAX_LEVEL, UPGRADES } from '../src/cars/upgrades.js';
import { worldLevels } from '../src/game/progress.js';
import { measure, playLevel } from '../tools/cars.mjs';

const MAXED = Object.fromEntries(UPGRADES.map(u => [u.id, MAX_LEVEL]));

for (const car of CAR_LIST) {
  for (const [label, spec] of [['stock', car], ['maxed', applyUpgrades(car, MAXED)]]) {
    test(`${car.id} (${label}): sits, launches, lands and flips like a car`, () => {
      const m = measure(spec);
      // measured from spawn, 5 cm above the ground: real sag 3–12 cm
      assert.ok(m.sag > 0.08 && m.sag < 0.17, `sag ${m.sag}`);
      assert.ok(m.pitch < 10, `full-gas launch pitches the nose ${m.pitch}°`);
      assert.ok(m.t50 > 1.5 && m.t50 < 6.5, `0–50 km/h in ${m.t50}s`);
      assert.equal(m.drop3, 'ok', '3 m drop');
      assert.equal(m.drop5, 'ok', '5 m drop');
      assert.equal(m.drop3tilt, 'ok', '3 m drop nose-down');
      assert.ok(m.flip > 1.2 && m.flip < 4, `backflip takes ${m.flip}s`);
    });

    test(`${car.id} (${label}): the bot finishes every level of world 1`, () => {
      for (const level of worldLevels(1)) {
        const run = playLevel(level, spec);
        assert.equal(run.state, 'finished', `${level.id} ended ${run.state} at x=${run.car.chassis.x.toFixed(0)}`);
      }
    });
  }
}

test('the cars differ the way the design table says', () => {
  const n = Object.fromEntries(CAR_LIST.map(c => [c.id, carNumbers(c)]));
  const most = k => CAR_LIST.reduce((a, c) => (n[c.id][k] > n[a.id][k] ? c : a)).id;
  assert.equal(most('topSpeed'), 'agonistiko');
  assert.equal(most('grip'), 'tzip');
  assert.equal(most('suspension'), 'teras');
  assert.ok(n.mini.air > n.kitrinaki.air * 1.5, 'mini spins much faster in the air');
  assert.ok(n.selinakatos.air > n.kitrinaki.air && n.selinakatos.suspension > n.kitrinaki.suspension);
  assert.ok(n.teras.air < n.kitrinaki.air && n.tzip.air < n.kitrinaki.air, 'heavy cars turn slowly in the air');
  assert.ok(n.agonistiko.grip < n.kitrinaki.grip, 'the racer slides');
});

test('every upgrade level makes its stat better', () => {
  const effect = { engine: ['topSpeed', 'accel'], grip: ['grip'], suspension: ['suspension'], air: ['air'] };
  for (const [stat, keys] of Object.entries(effect)) {
    for (let l = 1; l <= MAX_LEVEL; l++) {
      const a = carNumbers(applyUpgrades(CARS.kitrinaki, { [stat]: l - 1 }));
      const b = carNumbers(applyUpgrades(CARS.kitrinaki, { [stat]: l }));
      for (const k of keys) assert.ok(b[k] > a[k], `${stat} level ${l} improves ${k}`);
    }
  }
  assert.ok(applyUpgrades(CARS.kitrinaki, { magnet: 3 }).magnet > 1);
  for (let l = 2; l <= MAX_LEVEL; l++) assert.ok(upgradePrice(CARS.kitrinaki, l) > upgradePrice(CARS.kitrinaki, l - 1));
});
