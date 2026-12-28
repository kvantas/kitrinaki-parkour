// Special mechanics (step 8): surfaces, lava, gravity, platforms, seesaws, bridges, boosts, springs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run, STEP } from '../src/game/run.js';
import { CARS } from '../src/cars/specs.js';
import { drive } from '../tools/cars.mjs';
import { LEVEL_LIST } from '../src/levels/index.js';
import { collapse, withSpring } from '../src/levels/gates.js';

const car = CARS.kitrinaki;
const level = (pieces, extra = {}) => ({ id: 't', start: { x: 0, y: 0 }, killY: -20, pieces, ...extra });
const GAS = { gas: true, brake: false }, NONE = { gas: false, brake: false };
const settle = run => drive(run, NONE, () => false, 0.6);

// Seconds from standstill to `kmh` on a flat level of the given surface.
function launch(surface, kmh = 30) {
  const run = new Run(level([{ type: 'flat', len: 300 }], { surface }), car);
  settle(run);
  return drive(run, GAS, r => r.car.forwardSpeed >= kmh / 3.6, 20);
}

// Metres rolled from 15 m/s with no input.
function coast(surface) {
  const run = new Run(level([{ type: 'flat', len: 400 }], { surface }), car);
  settle(run);
  drive(run, GAS, r => r.car.forwardSpeed >= 15, 20);
  const x0 = run.car.chassis.x;
  drive(run, NONE, r => r.car.forwardSpeed < 0.3, 60);
  return run.car.chassis.x - x0;
}

test('ice: the wheels spin, the car gets going far slower than on grass', () => {
  const grass = launch('grass'), ice = launch('ice');
  assert.ok(ice > 2.5 * grass, `ice ${ice.toFixed(2)}s vs grass ${grass.toFixed(2)}s`);
  assert.ok(ice < 20, 'but it does get going');
});

// Metres to stop from 15 m/s with the brake held.
function brake(surface) {
  const run = new Run(level([{ type: 'flat', len: 400 }], { surface }), car);
  settle(run);
  drive(run, GAS, r => r.car.forwardSpeed >= 15, 30);
  const x0 = run.car.chassis.x;
  drive(run, { gas: false, brake: true }, r => r.car.forwardSpeed < 0.3, 60);
  return run.car.chassis.x - x0;
}

test('braking: snow takes longer than grass, ice much longer', () => {
  const grass = brake('grass'), snow = brake('snow'), ice = brake('ice');
  assert.ok(snow > 1.4 * grass && ice > 2.5 * snow, `grass ${grass.toFixed(1)} snow ${snow.toFixed(1)} ice ${ice.toFixed(1)} m`);
});

test('sand: rolling stops much sooner, and the car picks up speed slower', () => {
  const grass = coast('grass'), sand = coast('sand');
  assert.ok(sand < 0.5 * grass, `sand ${sand.toFixed(1)}m vs grass ${grass.toFixed(1)}m`);
  assert.ok(launch('sand', 50) > 1.3 * launch('grass', 50));
});

test('a piece can override the level surface', () => {
  const run = new Run(level([{ type: 'flat', len: 20 }, { type: 'flat', len: 20, surface: 'ice' }], { surface: 'sand' }), car);
  const names = run.world.bodies[0].shapes.map(s => s.userData?.surface);
  assert.ok(names.includes('sand') && names.includes('ice'));
});

test('lava: driving into it blows the car up; jumping over it does not', () => {
  let run = new Run(level([{ type: 'flat', len: 15 }, { type: 'lava', len: 6 }, { type: 'flat', len: 40 }]), car);
  drive(run, GAS, r => r.state !== 'playing', 10);
  assert.equal(run.state, 'exploding');
  assert.equal(run.car.cause, 'lava');

  run = new Run(level([{ type: 'flat', len: 40 }, { type: 'kicker', len: 8, rise: 1.2 }, { type: 'lava', len: 5 },
    { type: 'flat', len: 60 }]), car);
  drive(run, GAS, r => r.state !== 'playing' || r.car.chassis.x > 80, 20);
  assert.equal(run.state, 'playing');
});

test('gravity: a level can set it; the car falls with g', () => {
  for (const g of [9.81, 1.62]) {
    const run = new Run(level([{ type: 'flat', len: 40 }], { gravity: g }), car);
    for (const b of run.car.bodies) b.y += 100;
    drive(run, NONE, () => false, 1);
    assert.ok(Math.abs(run.car.chassis.vy + g) < 0.05 * g, `g=${g}: vy ${run.car.chassis.vy}`);
  }
});

test('moving platform: a parked car rides along; a lift carries it up', () => {
  let run = new Run(level([{ type: 'flat', len: 60 }], { objects: [{ type: 'platform', x: 2, y: 0.4, w: 8, dx: 10, period: 8 }] }), car);
  for (const b of run.car.bodies) b.y += 0.4;
  run.car.input.handbrake = true;
  const x0 = run.car.chassis.x;
  for (let t = 0; t < 4; t += STEP) run.fixedUpdate(STEP); // half a period: the platform moved +10 m
  assert.ok(Math.abs(run.car.chassis.x - x0 - 10) < 0.8, `moved ${(run.car.chassis.x - x0).toFixed(2)} m`);

  run = new Run(level([{ type: 'flat', len: 60 }], { objects: [{ type: 'platform', x: 2, y: 0.4, w: 8, dy: 5, period: 8 }] }), car);
  for (const b of run.car.bodies) b.y += 0.4;
  run.car.input.handbrake = true;
  const y0 = run.car.chassis.y;
  for (let t = 0; t < 4; t += STEP) run.fixedUpdate(STEP);
  assert.ok(Math.abs(run.car.chassis.y - y0 - 5) < 0.3, `lifted ${(run.car.chassis.y - y0).toFixed(2)} m`);
  assert.equal(run.state, 'playing');
});

test('seesaw: driving up tips it over, the car comes down the far side', () => {
  const run = new Run(level([{ type: 'flat', len: 80 }], { objects: [{ type: 'seesaw', x: 20, len: 12, height: 1.2 }] }), car);
  const plank = run.objects[0].body;
  const a0 = plank.angle;
  let tipped = false;
  drive(run, r => ({ gas: r.car.forwardSpeed < 5, brake: false }), r => {
    tipped ||= plank.angle < -0.1;
    return r.car.chassis.x > 40 || r.state !== 'playing';
  }, 30);
  assert.ok(a0 > 0.1, 'starts left end down');
  assert.ok(tipped, `plank tipped (angle ${plank.angle.toFixed(2)})`);
  assert.equal(run.state, 'playing');
  assert.ok(run.car.chassis.x > 40);
});

test('crumbling bridge: crossing fast works and the planks fall behind; stopping on it does not', () => {
  const lvl = level([{ type: 'flat', len: 40 }, { type: 'gap', len: 12 }, { type: 'flat', len: 60 }],
    { objects: [{ type: 'bridge', x: 40, len: 12 }] });
  let run = new Run(lvl, car);
  drive(run, GAS, r => r.car.chassis.x > 70 || r.state !== 'playing', 20);
  assert.equal(run.state, 'playing');
  drive(run, NONE, () => false, 2);
  const planks = run.objects[0].planks;
  assert.ok(planks.every(p => p.body.type === 'dynamic'), 'every plank fell');

  run = new Run(lvl, car);
  drive(run, GAS, r => r.car.chassis.x > 43, 20);
  drive(run, { gas: false, brake: true }, r => r.state !== 'playing', 8);
  assert.equal(run.state, 'exploding');
  assert.equal(run.car.cause, 'fall');
});

test('boost pad: the car leaves it much faster, but not past maxSpeed', () => {
  const exitSpeed = objects => {
    const run = new Run(level([{ type: 'flat', len: 200 }], { objects }), car);
    drive(run, r => ({ gas: r.car.forwardSpeed < 8, brake: false }), r => r.car.chassis.x > 60, 30);
    return run.car.forwardSpeed;
  };
  const plain = exitSpeed([]), boosted = exitSpeed([{ type: 'boost', x: 30, len: 20, accel: 12, maxSpeed: 20 }]);
  assert.ok(boosted > plain + 5, `plain ${plain.toFixed(1)} boosted ${boosted.toFixed(1)}`);
  assert.ok(boosted < 20.5);
});

test('spring: launches the car up at its speed, once', () => {
  const run = new Run(level([{ type: 'flat', len: 120 }], { objects: [{ type: 'spring', x: 20, len: 2, speed: 10 }] }), car);
  let vy = 0, launches = 0;
  drive(run, r => ({ gas: r.car.forwardSpeed < 6, brake: false }), r => {
    vy = Math.max(vy, r.car.chassis.vy);
    launches += r.events.filter(e => e.type === 'spring').length;
    r.events.length = 0;
    return r.car.chassis.x > 60;
  }, 30);
  assert.ok(Math.abs(vy - 10) < 1, `vy ${vy.toFixed(2)}`);
  assert.equal(launches, 1);
  assert.equal(run.state, 'playing', 'lands without exploding');
});

test('crumbling bridge: the collapse chases the car, and only a fast one outruns it', () => {
  const cross = (speed, fall) => {
    const run = new Run(level([{ type: 'flat', len: 60 }, { type: 'gap', len: 24 }, { type: 'flat', len: 60 }], { objects: [{ type: 'bridge', x: 60, len: 24, delay: 0.35, fall }] }), car);
    drive(run, r => ({ gas: r.car.forwardSpeed < speed, brake: false }), r => r.car.chassis.x > 95 || r.state !== 'playing', 30);
    return run.state === 'playing';
  };
  assert.ok(cross(17, 16) && !cross(10, 16), 'slower than the collapse goes down with it');
  assert.ok(cross(10, 9), 'a slow collapse lets a slow car over');
});

test('crumbling bridges: from world to world the car has less speed to spare, about as much as its upgrades give', () => {
  // The slowest share of the bot's speed that still gets over a bridge of 20 m, 18 m/s for the bot.
  const slowest = w => {
    const { delay, fall } = collapse(w, 20, 18);
    for (let k = 1; k > 0.4; k -= 0.02) {
      const run = new Run(level([{ type: 'flat', len: 60 }, { type: 'gap', len: 20 }, { type: 'flat', len: 60 }], { objects: [{ type: 'bridge', x: 60, len: 20, delay, fall }] }), car, { startX: 50 }), v = 18 * k;
      for (const b of run.car.bodies) b.vx = v;
      for (const x of run.car.wheels) x.body.w = -v / x.radius;
      drive(run, r => ({ gas: r.car.forwardSpeed < v, brake: false }), r => r.car.chassis.x > 90 || r.state !== 'playing', 10);
      if (run.state !== 'playing') return k;
    }
    return 0.4;
  };
  const all = [1, 2, 3, 4, 5, 6].map(slowest);
  for (let i = 1; i < 6; i++) assert.ok(all[i] >= all[i - 1], `${all.map(k => k.toFixed(2))}`);
  assert.ok(all[0] < 0.65 && all[5] > 0.78 && all[5] < 0.95, `${all.map(k => k.toFixed(2))}`);
});

test('drawbridge: in every level a car that does not brake for it is too early', () => {
  for (const l of LEVEL_LIST) for (const o of (l.objects ?? []).filter(o => o.type === 'drawbridge')) {
    const at = (o.x - o.button) / 18;   // s at the top speed of a new Κιτρινάκι
    assert.ok(o.time > 1.7 * at, `${l.id}: out after ${o.time} s, the car is there after ${at.toFixed(1)} s`);
  }
});

const hold = (extra = {}) => level([{ type: 'flat', len: 60 }, { type: 'gap', len: 10 }, { type: 'flat', len: 60 }], { objects: [{ type: 'hold', x: 60, len: 10, button: 48, ...extra }] });
const park = r => ({ gas: r.car.chassis.x < 46 && r.car.forwardSpeed < 6, brake: r.car.chassis.x > 44 && r.car.forwardSpeed > 0.3 });

test('hold bridge: comes down while the plate is pressed, goes up after the car has left it', () => {
  const run = new Run(hold(), car), b = run.objects[0];
  assert.ok(b.body.angle < -1, 'stands up at first');
  drive(run, park, () => b.ready, 20);
  assert.ok(b.ready && Math.abs(b.body.angle) < 0.02, 'down while the car waits on the plate');
  drive(run, park, () => false, 5);
  assert.ok(b.ready, 'and stays down as long as it waits');
  drive(run, { gas: false, brake: true }, r => r.car.chassis.x < 38, 20);   // backs off
  drive(run, NONE, () => false, 5);
  assert.ok(b.p === 0 && b.body.angle < -1, 'up again');
});

test('hold bridge: waiting and then full gas gets over; driving straight on does not', () => {
  let run = new Run(hold(), car), go = false;
  drive(run, r => ((go ||= r.objects[0].ready) ? GAS : park(r)), r => r.car.chassis.x > 85 || r.state !== 'playing', 30);
  assert.equal(run.state, 'playing');
  run = new Run(hold(), car);
  drive(run, GAS, r => r.car.chassis.x > 85 || r.state !== 'playing', 30);
  assert.notEqual(run.state, 'playing');
});

test('every world has hold bridges and springs in front of walls; no car gets over such a wall without the spring', () => {
  const walls = l => l.pieces.some((p, i) => p.type === 'drop' && p.height < 0 && l.pieces[i + 2]?.type === 'drop');
  for (let w = 1; w <= 6; w++) {
    const levels = LEVEL_LIST.filter(l => l.id[0] === String(w));
    assert.ok(levels.filter(l => l.objects.some(o => o.type === 'hold')).length >= 2, `hold bridges in world ${w}`);
    assert.ok(levels.filter(l => walls(l) && l.objects.some(o => o.type === 'spring')).length >= 2, `springs in world ${w}`);
  }
  for (const c of [CARS.kitrinaki, CARS.teras]) for (const spring of [true, false]) {
    const def = withSpring(level([{ type: 'flat', len: 140 }], { id: '1-t', surface: 'grass' }), 60);
    const run = new Run({ ...def, objects: def.objects.filter(o => spring || o.type !== 'spring') }, c);
    drive(run, r => ({ gas: r.car.forwardSpeed < 14, brake: false }), r => r.car.chassis.x > 100 || r.state !== 'playing', 20);
    assert.equal(run.car.chassis.x > 100, spring, `${c.id}, spring ${spring}: ${run.state} at ${run.car.chassis.x.toFixed(0)}`);
  }
});
