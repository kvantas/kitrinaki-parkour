// Rope bridges: they hang deep and sway under the car, carry one that comes slowly, and snap under one that lands on them hard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run, STEP } from '../src/game/run.js';
import { botInput } from '../src/game/bot.js';
import { CARS, CAR_LIST } from '../src/cars/specs.js';
import { applyUpgrades } from '../src/cars/upgrades.js';
import { ropePieces, HARD } from '../src/levels/gates.js';
import { lossCause } from '../src/game/needs.js';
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

test('every car gets over slowly, on Earth and on the Moon', () => {
  for (const car of CAR_LIST) for (const speed of [4, 5.5]) for (const gravity of [9.81, 3.24]) {
    const r = cross(car, speed, gravity);
    assert.ok(r.state === 'playing' && r.x > END + 45, `${car.id} at ${speed} m/s, g ${gravity}: ${r.state} at ${(r.x - START).toFixed(0)} m`);
  }
});

test('the deck hangs deep and shakes the car', () => {
  const knots = new Run(level(), CARS.kitrinaki).objects[0].knots.map(k => k.rest);
  assert.ok(Math.min(...knots) < knots[0] - 3, `sags ${(knots[0] - Math.min(...knots)).toFixed(1)} m over ${LEN} m`);
  for (const car of CAR_LIST) { const r = cross(car, 5.5); assert.ok(r.rock > 0.8 && r.sink > 0.2, `${car.id}: rocks at ${r.rock.toFixed(2)} rad/s, deck sinks ${r.sink.toFixed(2)} m`); }
});

test('a new Κιτρινάκι flat out lands on it too hard: the ropes snap and it falls', () => {
  for (const speed of [15, 18]) {
    const run = new Run(level(), CARS.kitrinaki);
    while (run.state === 'playing' && run.time < 30 && run.car.chassis.x < END + 20) { const b = botInput({ ...run, objects: [], trackDef: {}, car: run.car, terrain: run.terrain }); run.setInput(b.gas && run.car.forwardSpeed < speed, b.brake); run.fixedUpdate(STEP); }
    assert.ok(run.objects[0].broken, `${speed} m/s`);
    assert.equal(run.car.cause, 'fall');
    assert.equal(lossCause(run), 'rope');
  }
});

test('better suspension holds a harder landing, and each world has weaker ropes and a deeper deck', () => {
  const breaksAt = spec => {   // m/s straight down onto the middle
    for (let v = 4; v < 20; v += 0.25) {
      const run = new Run(level(), spec, { startX: 40 }), dx = START + LEN / 2 - run.car.chassis.x;
      for (const b of run.car.bodies) { b.x += dx; b.y += 3; b.updateTransform(); }
      for (let i = 0; i < 240 && !run.car.landed; i++) { for (const b of run.car.bodies) b.vy = -v; run.fixedUpdate(STEP); }
      if (run.objects[0].broken) return v;
    }
    return 20;
  };
  const at = [0, 3, 5].map(s => breaksAt(applyUpgrades(CARS.kitrinaki, { suspension: s })));
  assert.ok(at[0] < at[1] && at[1] < at[2], `breaks at ${at} m/s`);
  for (let w = 2; w <= 6; w++) assert.ok(HARD[w].sag > HARD[w - 1].sag && HARD[w].strength < HARD[w - 1].strength);
});

test('a car parked in the middle is rocked but stays on, whatever it weighs', () => {
  for (const car of [CARS.teras, CARS.kitrinaki, CARS.mini]) {
    const run = new Run(level(), car, { startX: 40 });
    for (let i = 0; i < 120 * 20; i++) {
      const v = run.car.forwardSpeed, stop = run.car.chassis.x > START + LEN / 2 - 3;
      run.setInput(!stop && v < 6, stop && v > 0.2);
      run.fixedUpdate(STEP);
    }
    const x = run.car.chassis.x;
    assert.equal(run.state, 'playing', car.id);
    assert.ok(x > START && x < END, `${car.id} at ${(x - START).toFixed(1)} m`);
  }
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
