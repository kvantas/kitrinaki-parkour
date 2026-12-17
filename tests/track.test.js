import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTerrain, groundAt } from '../src/game/terrain.js';
import { Run, STEP } from '../src/game/run.js';
import { botInput } from '../src/game/bot.js';
import { CARS } from '../src/cars/specs.js';
import { TEST_TRACK } from '../src/levels/prototype.js';

test('terrain builder: pieces join up, gaps leave a pit', () => {
  const t = buildTerrain({
    start: { x: 0, y: 0 },
    pieces: [{ type: 'flat', len: 10 }, { type: 'slope', len: 10, rise: 5 }, { type: 'gap', len: 4, rise: -1 }, { type: 'flat', len: 5 }],
  });
  assert.equal(t.polylines.length, 2);
  assert.equal(t.endX, 29);
  assert.equal(groundAt(t, 5).y, 0);
  assert.ok(Math.abs(groundAt(t, 15).y - 2.5) < 1e-9);
  assert.equal(groundAt(t, 22).y, -Infinity); // over the pit
  assert.equal(groundAt(t, 25).y, 4);
});

test('test track: the bot drives it to the end without exploding', () => {
  const run = new Run(TEST_TRACK, CARS.kitrinaki);
  const goal = run.terrain.endX - 15;
  let t = 0;
  while (run.state === 'playing' && run.car.chassis.x < goal && t < 120) {
    const i = botInput(run);
    run.setInput(i.gas, i.brake);
    run.fixedUpdate(STEP);
    t += STEP;
  }
  assert.equal(run.state, 'playing', `car exploded at x=${run.car.chassis.x.toFixed(1)} after ${t.toFixed(1)} s`);
  assert.ok(run.car.chassis.x >= goal, `stuck at x=${run.car.chassis.x.toFixed(1)}`);
});
