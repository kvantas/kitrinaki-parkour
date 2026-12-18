import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run, STEP, starsFor } from '../src/game/run.js';
import { botInput } from '../src/game/bot.js';
import { Tricks } from '../src/game/tricks.js';
import { buildTerrain, surfaceAt } from '../src/game/terrain.js';
import { CARS } from '../src/cars/specs.js';
import { LEVEL_LIST } from '../src/levels/index.js';
import { worldOf } from '../src/game/progress.js';
import { botCar, levelProblems, gateProblems } from '../tools/checkworld.mjs';
import { levelNeeds } from '../src/game/needs.js';

const car = CARS.kitrinaki;

function drive(run, maxTime, until = () => false) {
  let t = 0;
  while (run.state === 'playing' && t < maxTime && !until(run)) {
    const i = botInput(run);
    run.setInput(i.gas, i.brake);
    run.fixedUpdate(STEP);
    t += STEP;
  }
}

// Every level of every world: valid data, and the bot finishes it with the starter car at
// the upgrade level a player has around that world (tools/checkworld.mjs, BOT_UPGRADES).
for (const lvl of LEVEL_LIST) {
  test(`level ${lvl.id}: valid data`, () => {
    assert.deepEqual(levelProblems(lvl), []);
  });

  test(`level ${lvl.id}: every upgrade gate needs its upgrade`, () => {
    assert.deepEqual(gateProblems(lvl, worldOf(lvl.id)), []);
  });

  test(`level ${lvl.id}: the bot finishes it without exploding`, () => {
    const run = new Run(lvl, botCar(worldOf(lvl.id), levelNeeds(lvl)));
    drive(run, 2 * lvl.targetTime);
    assert.equal(run.state, 'finished', `${run.state} at x=${run.car.chassis.x.toFixed(1)}, t=${run.time.toFixed(1)}`);
    const r = run.result;
    assert.ok(r.stars >= 1);
    assert.equal(r.collected, run.coinsCollected);
  });
}

test('worlds: 6 worlds of 8 levels, ids N-1 … N-8, unique Greek names', () => {
  for (let w = 1; w <= 6; w++) {
    assert.deepEqual(LEVEL_LIST.filter(l => worldOf(l.id) === w).map(l => l.id), [1, 2, 3, 4, 5, 6, 7, 8].map(i => `${w}-${i}`));
  }
  const names = LEVEL_LIST.map(l => l.name);
  assert.equal(new Set(names).size, names.length);
  for (const n of names) assert.match(n, /[α-ωΑ-Ωάέήίόύώ]/);
});

test('checkpoint: a new run from the flag keeps position, time and coins', () => {
  const lvl = LEVEL_LIST.find(l => l.checkpoints.length);
  const run = new Run(lvl, car);
  drive(run, 200, r => r.checkpoint !== null);
  assert.ok(run.checkpoint, 'checkpoint reached');
  const cp = run.checkpoint;
  assert.equal(cp.startX, lvl.checkpoints[0]);
  assert.ok(cp.collected.length > 0 && cp.time > 0);

  run.car.explode(); // lose after the flag; later coins are not kept
  assert.equal(run.state, 'exploding');
  const again = new Run(lvl, car, run.checkpoint);
  assert.ok(Math.abs(again.car.chassis.x - cp.startX) < 0.01);
  assert.equal(again.time, cp.time);
  assert.equal(again.coinsCollected, cp.collected.length);
  drive(again, 2 * lvl.targetTime);
  assert.equal(again.state, 'finished');
  assert.ok(again.time > cp.time);
});

test('a car with a run-up drives through a loop and comes out the other side', () => {
  const def = { start: { x: 0, y: 0 }, killY: -20, pieces: [{ type: 'flat', len: 60 }, { type: 'loop', radius: 3.5 }, { type: 'flat', len: 50 }] };
  const run = new Run(def, car);
  assert.equal(run.terrain.loops.length, 1);
  let maxY = -Infinity, turned = 0, prev = 0;
  run.car.input.gas = true;
  while (run.state === 'playing' && run.time < 30 && run.car.chassis.x < 60 + 3.5 + 6) {
    run.fixedUpdate(STEP);
    const c = run.car.chassis;
    maxY = Math.max(maxY, c.y);
    turned += Math.atan2(Math.sin(c.angle - prev), Math.cos(c.angle - prev)); prev = c.angle;
  }
  assert.equal(run.state, 'playing', 'did not explode');
  assert.ok(run.car.chassis.x >= 69.5, `got out the other side (x=${run.car.chassis.x.toFixed(1)})`);
  assert.ok(maxY > 6, `reached the top of the loop (y=${maxY.toFixed(1)})`);
  assert.ok(turned > 5.5, `rotated a full turn (${turned.toFixed(1)} rad)`);
});

test('terrain: steps have vertical risers and a loop leaves the ground intact', () => {
  const t = buildTerrain({ start: { x: 0, y: 0 }, pieces: [{ type: 'steps', len: 10, rise: 1, count: 5 }, { type: 'loop', radius: 3 }, { type: 'flat', len: 5 }] });
  assert.equal(t.endX, 19);
  assert.ok(Math.abs(surfaceAt(t, 5) - 0.6) < 1e-9);
  assert.equal(surfaceAt(t, 12), 1); // under the loop the ground is flat
  assert.deepEqual(t.polylines.map(l => l.kind), ['loop', 'loop', 'ground']);
  assert.throws(() => buildTerrain({ start: { x: 0, y: 0 }, pieces: [{ type: 'steps', len: 4, rise: 2, count: 2 }] }));
});

// ---- tricks (synthetic input, 120 Hz)

function fly(tricks, { seconds, spin, landAngle = 0, groundAngle = 0, wheels = [2, 2] }) {
  const events = [];
  const steps = Math.round(seconds / STEP);
  let angle = 0;
  for (let i = 0; i < steps; i++) {
    angle += spin * STEP;
    events.push(...tricks.update(STEP, { airborne: true, angle, groundAngle, wheels: 0 }));
  }
  angle = landAngle;
  // wheels touch down one after the other
  for (let i = 0; i < 20; i++) {
    const n = i < wheels[0] ? 0 : i < wheels[1] ? 1 : 2;
    events.push(...tricks.update(STEP, { airborne: false, angle, groundAngle, wheels: n }));
  }
  return events;
}

test('tricks: a full backflip then a safe landing gives one backflip', () => {
  const ev = fly(new Tricks(), { seconds: 0.8, spin: 2 * Math.PI / 0.8 });
  const flips = ev.filter(e => e.type === 'flip');
  assert.equal(flips.length, 1);
  assert.equal(flips[0].n, 1);
  assert.equal(flips[0].label, 'Ανάποδη τούμπα');
  assert.equal(flips[0].coins, 10);
});

test('tricks: a frontflip is negative, a double flip pays twice', () => {
  const front = fly(new Tricks(), { seconds: 0.8, spin: -2 * Math.PI / 0.8 }).find(e => e.type === 'flip');
  assert.equal(front.n, -1);
  assert.equal(front.label, 'Μπροστινή τούμπα');
  const dbl = fly(new Tricks(), { seconds: 1.4, spin: 4 * Math.PI / 1.4 }).find(e => e.type === 'flip');
  assert.equal(dbl.n, 2);
  assert.equal(dbl.coins, 20);
});

test('tricks: big air and perfect landing', () => {
  const ev = fly(new Tricks(), { seconds: 1.6, spin: 0 });
  assert.deepEqual(ev.map(e => e.type), ['air', 'perfect']);
  assert.equal(ev[0].coins, 2); // 1 + one extra 0.5 s above 1 s
  assert.equal(ev[1].coins, 5);
  // wheels 0.3 s apart or a crooked landing: no perfect landing
  const late = new Tricks(), tilted = new Tricks();
  assert.ok(!fly(late, { seconds: 0.6, spin: 0, wheels: [0, 19] }).some(e => e.type === 'perfect'));
  assert.ok(!fly(tilted, { seconds: 0.6, spin: 0, landAngle: 0.4 }).some(e => e.type === 'perfect'));
  // a short hop is nothing
  assert.equal(fly(new Tricks(), { seconds: 0.2, spin: 0 }).length, 0);
});

test('tricks: an explosion gives no reward', () => {
  const t = new Tricks();
  for (let i = 0; i < 96; i++) t.update(STEP, { airborne: true, angle: i * 0.065, wheels: 0 });
  assert.deepEqual(t.update(STEP, { airborne: false, angle: 0, wheels: 1, exploded: true }), []);
  for (let i = 0; i < 20; i++) assert.deepEqual(t.update(STEP, { airborne: false, angle: 0, wheels: 2, exploded: true }), []);
  // and landing while the car is dead right after the flip is not rewarded either
  const t2 = new Tricks();
  for (let i = 0; i < 96; i++) t2.update(STEP, { airborne: true, angle: i * 0.065, wheels: 0 });
  t2.update(STEP, { airborne: false, angle: 0, wheels: 1 });
  assert.deepEqual(t2.update(STEP, { airborne: false, angle: 0, wheels: 1, exploded: true }), []);
  assert.deepEqual(t2.update(STEP, { airborne: false, angle: 0, wheels: 2 }), []);
});

test('stars: finished, all coins, target time', () => {
  const base = { finished: true, collected: 5, total: 5, time: 40, targetTime: 50 };
  assert.equal(starsFor(base), 3);
  assert.equal(starsFor({ ...base, time: 60 }), 2);
  assert.equal(starsFor({ ...base, collected: 4, time: 60 }), 1);
  assert.equal(starsFor({ ...base, collected: 4 }), 2);
  assert.equal(starsFor({ ...base, finished: false }), 0);
});
