// The hills at the two ends of a level: no car gets over them, and backing into the first one is harmless.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run, STEP } from '../src/game/run.js';
import { LEVELS } from '../src/levels/index.js';
import { CAR_LIST } from '../src/cars/specs.js';
import { applyUpgrades } from '../src/cars/upgrades.js';
import { groundAt } from '../src/game/terrain.js';

const MAXED = { engine: 5, grip: 5, suspension: 5, air: 5, magnet: 5 };

test('end hills are steep ground, not walls, and start exactly at the ends of the track', () => {
  const { terrain } = new Run(LEVELS['1-1'], CAR_LIST[0]);
  const { startX, endX } = terrain, y0 = groundAt(terrain, startX).y, y1 = groundAt(terrain, endX).y;
  assert.ok(groundAt(terrain, startX - 1).y - y0 < 0.2 && groundAt(terrain, startX - 8).y - y0 > 10);
  assert.ok(groundAt(terrain, endX + 1).y - y1 < 0.2 && groundAt(terrain, endX + 8).y - y1 > 10);
});

for (const id of ['1-1', '4-1', '5-1']) test(`level ${id}: no car climbs the hill at the start, and none breaks on it`, () => {
  const limit = LEVELS[id].gravity ? 20 : 12;   // m, of a hill 40 m high; weak gravity: every car rolls further up
  for (const car of CAR_LIST) for (const levels of [{}, MAXED]) {
    const run = new Run(LEVELS[id], applyUpgrades(car, levels)), y0 = run.car.chassis.y;
    let top = 0;
    for (let i = 0; i < 120 * 10; i++) {
      run.setInput(false, true);
      run.fixedUpdate(STEP);
      top = Math.max(top, run.car.chassis.y - y0);
    }
    assert.equal(run.state, 'playing', `${car.id} exploded`);
    assert.ok(top < limit, `${car.id} got ${top.toFixed(1)} m up`);
  }
});

test('a car at top speed is stopped by the hill at the end', () => {
  for (const car of CAR_LIST) {
    const spec = applyUpgrades(car, MAXED), level = { ...LEVELS['1-1'], finishX: 1e6 };
    const { terrain } = new Run(level, spec), run = new Run(level, spec, { startX: terrain.endX - 9 });
    for (const b of run.car.bodies) b.vx = spec.engine.maxWheelSpeed * spec.wheels[0].radius;
    for (let i = 0; i < 120 * 8 && run.state === 'playing'; i++) { run.setInput(true, false); run.fixedUpdate(STEP); }
    assert.ok(run.car.chassis.x < terrain.right, `${car.id} left the level`);
  }
});
