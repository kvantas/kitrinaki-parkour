// Going round a loop: the car stays in the picture, and changes lanes smoothly (render/loops.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run, STEP } from '../src/game/run.js';
import { LEVELS } from '../src/levels/index.js';
import { CARS } from '../src/cars/specs.js';
import { applyUpgrades } from '../src/cars/upgrades.js';
import { groundAt } from '../src/game/terrain.js';
import { coinShift, loopDepth } from '../src/render/loops.js';

const VIEW = { x: 12, y: 6.75 };   // m from the centre of the picture to its edges
const SPEC = applyUpgrades(CARS.selinakatos, { engine: 5, grip: 5, suspension: 5 });

// Drives round loop n of a level at 15 m/s, calling each(run, loop) after every step. true = made it.
function ride(id, n, each) {
  const level = LEVELS[id], { terrain } = new Run(level, SPEC), l = terrain.loops[n], floor = groundAt(terrain, l.x).y;
  let x = l.x - l.r - 20;
  while (!(Math.abs(groundAt(terrain, x).y - floor) < 1)) x++;
  const run = new Run(level, SPEC, { startX: x }), loop = run.terrain.loops[n];
  for (const b of run.car.bodies) b.vx = 15;
  for (let i = 0; i < 120 * 12 && run.state === 'playing'; i++) {
    run.setInput(true, false);
    run.fixedUpdate(STEP);
    each(run, loop);
    if (run.car.chassis.x > loop.x + loop.r + 3) return true;
  }
  return false;
}

test('the car stays in the picture in every big loop of the Moon', () => {
  for (const id of ['5-4', '5-8']) new Run(LEVELS[id], SPEC).terrain.loops.forEach((l, n) => ride(id, n, run => {
    const c = run.car.chassis, dx = Math.abs(c.x - run.camera.x), dy = Math.abs(c.y - run.camera.y);
    assert.ok(dx < VIEW.x - 2 && dy < VIEW.y - 1, `${id} loop ${n} (r ${l.r}): ${dx.toFixed(1)}, ${dy.toFixed(1)} m off the centre`);
  }));
});

test('lanes: near on the way in, far on the way out, back at the end, without jumps', () => {
  for (const [id, n] of [['1-3', 0], ['4-5', 1], ['5-4', 1]]) {
    let last = 0, deepest = 0, top = null;
    const done = ride(id, n, (run, l) => {
      const depth = loopDepth(run)?.depth ?? 0, c = run.car.chassis;
      assert.ok(Math.abs(depth - last) < 0.12, `${id}: from ${last.toFixed(2)} to ${depth.toFixed(2)} at x ${(c.x - l.x).toFixed(1)}`);
      if (top === null && l.passedTop) top = depth;
      if (c.x < l.x - l.r) assert.equal(depth, 0);
      deepest = Math.max(deepest, depth);
      last = depth;
    });
    assert.ok(done, `${id}: the car goes round`);
    assert.ok(Math.abs(top - 0.3) < 0.1 && deepest > 0.95 && last === 0, `${id}: top ${top}, deepest ${deepest}, end ${last}`);
  }
});

test('coins on the road stay where they are, coins in a loop move with its lane', () => {
  const { terrain } = new Run(LEVELS['1-3'], SPEC), l = terrain.loops[0], ground = l.y - l.r;
  assert.deepEqual(coinShift(terrain, { x: l.x - 2, y: ground + 1 }), { x: 0, y: 0 });
  assert.deepEqual(coinShift(terrain, { x: l.x - 40, y: ground + 5 }), { x: 0, y: 0 });
  const early = coinShift(terrain, { x: l.x + 2.5, y: l.y }), late = coinShift(terrain, { x: l.x - 2.5, y: l.y });
  assert.ok(late.x > early.x && late.y < early.y);
});
