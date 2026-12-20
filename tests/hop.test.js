// The unsticking hop: gas and brake together while (nearly) stopped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run, STEP } from '../src/game/run.js';
import { CARS } from '../src/cars/specs.js';
import { HOP } from '../src/game/car.js';

const flat = { start: { x: 0, y: 0 }, killY: -20, pieces: [{ type: 'flat', len: 200 }] };
const steps = (run, n, gas, brake) => { for (let i = 0; i < n; i++) { run.setInput(gas, brake); run.fixedUpdate(STEP); } };
const hops = run => { const n = run.events.filter(e => e.type === 'hop').length; run.events.length = 0; return n; };

test('hop: gas + brake while stopped throws the car up, once per press, with a cooldown', () => {
  const run = new Run(flat, CARS.kitrinaki);
  steps(run, 120, false, false);
  run.events.length = 0;
  const y0 = run.car.chassis.y;
  let top = y0;
  for (let i = 0; i < 60; i++) { steps(run, 1, true, true); top = Math.max(top, run.car.chassis.y); }
  assert.equal(hops(run), 1, 'holding both keys hops once');
  assert.ok(top - y0 > 0.6, `rose ${(top - y0).toFixed(2)} m`);
  steps(run, 180, false, false);
  steps(run, 1, true, true);
  assert.equal(hops(run), 1, 'a fresh press after the cooldown hops again');
  steps(run, 1, false, false); steps(run, 1, true, true);
  assert.equal(hops(run), 0, 'not during the cooldown');
  assert.ok(HOP.cooldown > 0.5);
});

test('hop: not while driving fast, not in the air', () => {
  const run = new Run(flat, CARS.kitrinaki);
  steps(run, 400, true, false);
  assert.ok(run.car.forwardSpeed > 5);
  run.events.length = 0;
  steps(run, 1, true, true);
  assert.equal(hops(run), 0);
  const air = new Run(flat, CARS.kitrinaki);
  steps(air, 120, false, false);
  for (const b of air.car.bodies) b.vy = 6;
  steps(air, 20, false, false);
  assert.ok(air.car.airborne);
  air.events.length = 0;
  steps(air, 1, true, true);
  assert.equal(hops(air), 0);
});

test('hop: gets a car stuck at a 0.8 m wall over it', () => {
  const wall = { start: { x: 0, y: 0 }, killY: -20, pieces: [{ type: 'flat', len: 20 }, { type: 'gap', len: 0.01, rise: 0.8 }, { type: 'flat', len: 100 }] };
  const stuck = new Run(wall, CARS.kitrinaki);
  steps(stuck, 600, true, false);
  assert.ok(stuck.car.chassis.x < 20, 'cannot drive up the wall');
  const free = new Run(wall, CARS.kitrinaki);
  steps(free, 600, true, false);
  // hop, let go while rising (gas in the air would tip the nose up), then drive on
  for (let t = 0; t < 4 && free.car.chassis.x < 21; t++) { steps(free, 1, true, true); steps(free, 40, false, false); steps(free, 200, true, false); }
  assert.equal(free.state, 'playing');
  assert.ok(free.car.chassis.x > 22, `got over (x=${free.car.chassis.x.toFixed(1)})`);
});
