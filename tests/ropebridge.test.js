// Rope bridges: they sway under the car, throw it up at both ends, and never drop it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run, STEP } from '../src/game/run.js';
import { botInput } from '../src/game/bot.js';
import { CARS, CAR_LIST } from '../src/cars/specs.js';
import { applyUpgrades } from '../src/cars/upgrades.js';
import { ropePieces } from '../src/levels/gates.js';
import { LEVELS, LEVEL_LIST } from '../src/levels/index.js';
import { dropStaleGhosts, trackMark } from '../src/minigames/ghost.js';

const START = 68, LEN = 32, END = START + LEN;   // m: where the deck hangs
const level = (gravity = 9.81) => ({ id: 't', gravity, start: { x: 0, y: 0 }, killY: -25,
  pieces: [{ type: 'flat', len: 60 }, ...ropePieces(LEN, gravity), { type: 'flat', len: 80 }], objects: [{ type: 'rope', x: START, len: LEN }] });

// Drives over at up to `speed` m/s. → { state, x, jumps: longest flight (s) from each end, rock: mean spin (rad/s), sink (m) }
function cross(car, speed, gravity) {
  const run = new Run(level(gravity), car), out = { jumps: [0, 0], rock: 0, sink: 0 }, { knots } = run.objects[0];
  let from = null, air = 0, spin = 0, steps = 0;
  for (let i = 0; i < 120 * 60 && run.state === 'playing' && run.car.chassis.x < END + 50; i++) {
    const b = botInput(run), c = run.car.chassis;
    run.setInput(b.gas && run.car.forwardSpeed < speed, b.brake);
    run.fixedUpdate(STEP);
    if (c.x > START && c.x < END) { spin += c.w * c.w; steps++; out.sink = Math.max(out.sink, ...knots.map(k => -k.q)); }
    if (run.car.airborne) { from ??= c.x; air += STEP; continue; }
    if (air && from > START - 4 && from < START + 5) out.jumps[0] = Math.max(out.jumps[0], air);
    if (air && from > END - 5 && from < END + 9) out.jumps[1] = Math.max(out.jumps[1], air);
    from = null; air = 0;
  }
  return { ...out, rock: Math.sqrt(spin / steps), state: run.state, x: run.car.chassis.x };
}

test('every car gets over, slowly or fast, on Earth and on the Moon', () => {
  for (const car of CAR_LIST) for (const speed of [4, 10, 18]) for (const gravity of [9.81, 3.24]) {
    const r = cross(car, speed, gravity);
    assert.ok(r.state === 'playing' && r.x > END + 45, `${car.id} at ${speed} m/s, g ${gravity}: ${r.state} at ${(r.x - START).toFixed(0)} m`);
  }
});

test('at speed every car jumps at the start and at the end, and is shaken in between', () => {
  for (const car of CAR_LIST) {
    const r = cross(car, 18);
    assert.ok(r.jumps[0] > 0.4 && r.jumps[1] > 0.3, `${car.id}: jumps ${r.jumps.map(j => j.toFixed(2))} s`);
    assert.ok(r.rock > 0.8 && r.sink > 0.3, `${car.id}: rocks at ${r.rock.toFixed(2)} rad/s, deck sinks ${r.sink.toFixed(2)} m`);
    const slow = cross(car, 5).rock;   // the deck writhes by itself, so slow cars rock as well
    assert.ok(slow > 0.6, `${car.id} slowly: rocks at ${slow.toFixed(2)} rad/s`);
  }
});

test('fully upgraded cars flat out are not flipped by the end of the deck', () => {
  for (const car of CAR_LIST) for (const speed of [20, 26]) {
    const spec = applyUpgrades(car, { engine: 5, grip: 5, suspension: 5, air: 5 });
    if (speed > spec.engine.maxWheelSpeed * spec.wheels[0].radius + 2) continue;
    const run = new Run(level(), spec, { startX: 40 });
    for (const b of run.car.bodies) b.vx = speed;
    for (const w of run.car.wheels) w.body.w = -speed / w.radius;
    for (let i = 0; i < 120 * 20 && run.state === 'playing' && run.car.chassis.x < END + 70; i++) {
      const b = botInput(run);
      run.setInput(b.gas || (!run.car.airborne && run.car.chassis.x < END), b.brake);
      run.fixedUpdate(STEP);
    }
    assert.equal(run.state, 'playing', `${car.id} at ${speed} m/s: ${run.car.cause} at ${(run.car.chassis.x - END).toFixed(0)} m past the end`);
  }
});

test('a car parked in the middle hangs there and the deck calms down', () => {
  const run = new Run(level(), CARS.teras, { startX: 40 });
  for (let i = 0; i < 120 * 20; i++) {
    const v = run.car.forwardSpeed, stop = run.car.chassis.x > START + LEN / 2 - 3;
    run.setInput(!stop && v < 6, stop && v > 0.2);
    run.fixedUpdate(STEP);
  }
  const { knots } = run.objects[0], x = run.car.chassis.x;
  assert.equal(run.state, 'playing');
  assert.ok(x > START && x < END, `at ${(x - START).toFixed(1)} m`);
  assert.ok(Math.max(...knots.map(k => Math.abs(k.v))) < 0.5, 'no wild swinging');
});

test('the same drive gives the same bridge', () => {
  const end = () => { const run = new Run(level(), CARS.mini); for (let i = 0; i < 120 * 9; i++) { run.setInput(true, false); run.fixedUpdate(STEP); } return [run.car.chassis.x, run.car.chassis.y, ...run.objects[0].knots.map(k => k.q)]; };
  assert.deepEqual(end(), end());
});

test('bridges hang in every world, first in 1-4', () => {
  const ids = LEVEL_LIST.filter(l => l.objects?.some(o => o.type === 'rope')).map(l => l.id);
  assert.equal(ids[0], '1-4');
  assert.deepEqual([...new Set(ids.map(id => id[0]))], ['1', '2', '3', '4', '5', '6']);
});

test('ghosts of a track that has changed are dropped', () => {
  const g = track => ({ time: 50, car: 'kitrinaki', up: {}, inputs: [], ...(track && { track }) });
  const ghosts = { '1-1': g(), '1-2': g(trackMark(LEVELS['1-2'])), '1-3': g(12), '1-4': g(), '1-6': g(trackMark(LEVELS['1-6'])), '1-7': g(Math.floor(trackMark(LEVELS['1-7']) * 10) / 10), 'x-9': g() };
  const save = { minigames: { ghosts } };
  dropStaleGhosts(save);
  assert.deepEqual(Object.keys(ghosts), ['1-1', '1-2', '1-6']);
});
