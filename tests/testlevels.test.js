// Developer test levels (one per mechanic): they build, are reachable by ?level=, and the bot can finish them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run } from '../src/game/run.js';
import { surfaceAt } from '../src/game/terrain.js';
import { CARS } from '../src/cars/specs.js';
import { LEVELS, LEVEL_LIST } from '../src/levels/index.js';
import { TEST_LEVELS } from '../src/levels/test.js';
import { playLevel } from '../tools/cars.mjs';
import { botCar, gateProblems } from '../tools/checkworld.mjs';
import { levelNeeds } from '../src/game/needs.js';

test('test levels: in LEVELS (for ?level=), not in the menus', () => {
  for (const l of TEST_LEVELS) {
    assert.equal(LEVELS[l.id], l);
    assert.ok(!LEVEL_LIST.includes(l));
  }
});

for (const lvl of TEST_LEVELS) {
  test(`test level ${lvl.id}: builds, coins resolve, finish line is on the ground`, () => {
    const run = new Run(lvl, CARS.kitrinaki);
    assert.ok(run.coins.length > 0 && lvl.targetTime > 0);
    for (const c of run.coins) {
      const h = c.y - surfaceAt(run.terrain, c.x);
      assert.ok(h >= 0.3 && h <= 8, `coin at x=${c.x} is ${h} m above the ground`);
    }
    assert.ok(run.finishX > run.terrain.startX + 100);
    assert.ok(Number.isFinite(surfaceAt(run.terrain, run.finishX)));
  });

  // Every mechanic can be passed by the bot's full-gas driving (platform phases are tuned for it).
  test(`test level ${lvl.id}: the bot finishes it`, () => {
    const run = playLevel(lvl, botCar(0, levelNeeds(lvl)));
    assert.equal(run.state, 'finished', `${run.state} at x=${run.car.chassis.x.toFixed(1)}, t=${run.time.toFixed(1)}`);
    assert.ok(run.time <= lvl.targetTime * 1.5, `slow: ${run.time.toFixed(1)} s`);
  });
}

test('test levels: each upgrade gate stops the car one engine level below what it needs', () => {
  for (const lvl of TEST_LEVELS) assert.deepEqual(gateProblems(lvl, 0), []);
});
