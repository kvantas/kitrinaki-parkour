// Every car drives believably and can finish world 1; the cars differ the way the design table says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARS, CAR_LIST } from '../src/cars/specs.js';
import { applyUpgrades, carNumbers, carStats, upgradePrice, MAX_LEVEL, UPGRADES } from '../src/cars/upgrades.js';
import { LEVEL_LIST } from '../src/levels/index.js';
import { worldLevels } from '../src/game/progress.js';
import { measure, playLevel, drive } from '../tools/cars.mjs';
import { Run } from '../src/game/run.js';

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

    // World 1 has long pits and engine gates, so a stock car need not get through all of it (the
    // Κιτρινάκι at each world's upgrade level is checked in levels.test.js); a maxed car of any kind must.
    if (label === 'maxed') test(`${car.id} (${label}): the bot finishes every level of world 1`, () => {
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
  assert.equal(most('grip'), 'teras');
  assert.equal(most('suspension'), 'selinakatos');
  assert.ok(n.mini.air > n.kitrinaki.air * 1.5, 'mini spins much faster in the air');
  assert.ok(n.teras.air < n.mini.air && n.tzip.air < n.mini.air, 'heavy cars turn slowly in the air');
});

test('the cars are a ladder: the Κιτρινάκι is the weakest at everything, a dearer car is better overall', () => {
  const base = carNumbers(CARS.kitrinaki);
  for (const c of CAR_LIST.slice(1)) for (const [k, v] of Object.entries(carNumbers(c))) assert.ok(v > base[k], `${c.id} ${k}: ${v.toFixed(2)} is not above ${base[k].toFixed(2)}`);
  const total = c => Object.values(carStats(c)).reduce((a, b) => a + b);
  const ladder = CAR_LIST.filter(c => !c.secret).sort((a, b) => a.price - b.price);
  ladder.slice(1).forEach((c, i) => {
    assert.ok(total(c) > total(ladder[i]), `${c.id} ${total(c).toFixed(2)} vs ${ladder[i].id} ${total(ladder[i]).toFixed(2)}`);
    assert.ok(c.power > ladder[i].power);
  });
});

test('reverse is quick: over 35 km/h for the Κιτρινάκι, over 30 for every car', () => {
  for (const c of CAR_LIST) {
    const run = new Run({ id: 't', start: { x: 0, y: 0 }, killY: -20, pieces: [{ type: 'flat', len: 300 }] }, c, { startX: 250 });
    drive(run, { gas: false, brake: true }, () => false, 6);
    assert.ok(-run.car.forwardSpeed * 3.6 > (c.id === 'kitrinaki' ? 35 : 30), `${c.id}: ${(-run.car.forwardSpeed * 3.6).toFixed(0)} km/h`);
  }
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

test('loops: every car, fully upgraded, gets round at any entry speed (bevelled chassis)', () => {
  for (const car of CAR_LIST) {
    const spec = applyUpgrades(car, MAXED);
    for (const r of [3.5, 4.5]) {
      for (const v of [12, 18, 24, 28]) {
        const run = new Run({ id: 't', start: { x: 0, y: 0 }, killY: -20,
          pieces: [{ type: 'flat', len: 300 }, { type: 'loop', radius: r }, { type: 'flat', len: 100 }] }, spec);
        const c = run.car.chassis;
        drive(run, rr => { const near = c.x > 290; return { gas: near || rr.car.forwardSpeed < v, brake: !near && rr.car.forwardSpeed > v + 0.5 }; },
          rr => rr.state !== 'playing' || c.x > 330, 40);
        assert.ok(run.state === 'playing' && c.x > 330, `${car.id} r=${r} v=${v}: ${run.state} at x=${c.x.toFixed(1)}`);
      }
    }
  }
});

test('the last level: a fully upgraded Κιτρινάκι beats it, one without upgrades does not', () => {
  const last = LEVEL_LIST[LEVEL_LIST.length - 1];
  assert.equal(last.id, '6-8');
  assert.equal(playLevel(last, applyUpgrades(CARS.kitrinaki, MAXED)).state, 'finished');
  assert.notEqual(playLevel(last, CARS.kitrinaki).state, 'finished');
});
