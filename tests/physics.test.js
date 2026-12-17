// Physics acceptance tests (PLAN.md §2.5). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/physics/world.js';
import { Circle, Polygon } from '../src/physics/shapes.js';
import { Car } from '../src/game/car.js';
import { CARS } from '../src/cars/specs.js';

const DT = 1 / 120;
const G = 9.81;
const STARTER = CARS.kitrinaki;
const RIDE_HEIGHT = 0.71; // chassis centre above ground when the wheels just touch

function run(world, seconds, each) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    if (each && each(i * DT) === false) return;
    world.step(DT);
  }
}

function ball(world, x, y, r, opts = {}) {
  const b = world.createBody({ x, y });
  world.addShape(b, new Circle(r, opts));
  b.setMassFromShapes();
  return b;
}

function hills(world, opts = {}) {
  const pts = [];
  for (let x = -20; x <= 400; x += 0.5) pts.push({ x, y: 2 * Math.sin(x / 6) });
  world.addPolyline(pts, opts);
}

function driveCar(world, spec = STARTER, x = 0, y = RIDE_HEIGHT, angle = 0) {
  const car = new Car(world, spec, x, y, angle);
  return car;
}

function stepCar(world, car, seconds, each) {
  run(world, seconds, t => {
    const r = each?.(t);
    car.update(DT);
    return r;
  });
}

// ------------------------------------------------------------------ 1
test('1. free fall time matches sqrt(2h/g)', () => {
  const w = new World();
  w.addPolyline([{ x: -10, y: 0 }, { x: 10, y: 0 }]);
  const b = ball(w, 0, 10.5, 0.5);
  let tHit = null;
  run(w, 3, t => { if (tHit === null && b.y - 0.5 <= 0) tHit = t; });
  const expected = Math.sqrt(2 * 10 / G);
  assert.ok(tHit !== null, 'ball never landed');
  assert.ok(Math.abs(tHit - expected) / expected < 0.02, `t=${tHit.toFixed(4)} expected ${expected.toFixed(4)}`);
  assert.ok(Math.abs(b.y - 0.5) < 0.01, `ball rests at y=${b.y.toFixed(4)} (should be 0.5)`);
});

// ------------------------------------------------------------------ 2
test('2. slide down a frictionless ramp and fly a parabola', () => {
  const w = new World();
  const th = Math.PI / 6, L = 5, H = 10, r = 0.25;
  const ax = 0, ay = H, bx = L * Math.cos(th), by = H - L * Math.sin(th);
  const [ramp] = w.addPolyline([{ x: ax, y: ay }, { x: bx, y: by }], { friction: 0 });
  w.addPolyline([{ x: -10, y: 0 }, { x: 100, y: 0 }], { friction: 0 });
  const b = ball(w, ax + r * ramp.nx, ay + r * ramp.ny + 0.001, r, { friction: 0 });

  const launchX = bx + r * ramp.nx, launchY = by + r * ramp.ny;
  const v0 = Math.sqrt(2 * G * L * Math.sin(th));
  // Analytic landing: centre height reaches r
  const vy0 = -v0 * Math.sin(th), vx0 = v0 * Math.cos(th);
  const tf = (vy0 + Math.sqrt(vy0 * vy0 + 2 * G * (launchY - r))) / G;
  const range = vx0 * tf;

  let launchSpeed = null, landX = null;
  run(w, 5, () => {
    if (launchSpeed === null && b.x >= launchX) launchSpeed = Math.hypot(b.vx, b.vy);
    if (launchSpeed !== null && landX === null && b.y - r <= 0.01) { landX = b.x; return false; }
  });
  assert.ok(Math.abs(launchSpeed - v0) / v0 < 0.02, `launch speed ${launchSpeed?.toFixed(3)} expected ${v0.toFixed(3)}`);
  const got = landX - launchX;
  assert.ok(Math.abs(got - range) / range < 0.03, `range ${got.toFixed(3)} expected ${range.toFixed(3)}`);
});

// ------------------------------------------------------------------ 3
test('3. car parked on flat ground settles and stays still for 60 s', () => {
  const w = new World();
  w.addPolyline([{ x: -50, y: 0 }, { x: 50, y: 0 }]);
  const car = driveCar(w, STARTER, 0, RIDE_HEIGHT + 0.05);
  stepCar(w, car, 5);
  const x5 = car.chassis.x, y5 = car.chassis.y;
  let maxSpeed = 0;
  stepCar(w, car, 55, () => {
    for (const b of car.bodies) maxSpeed = Math.max(maxSpeed, Math.hypot(b.vx, b.vy), Math.abs(b.w) * 0.4);
  });
  assert.equal(car.state, 'driving');
  assert.ok(maxSpeed < 0.02, `max speed while parked ${maxSpeed.toFixed(4)} m/s`);
  assert.ok(Math.hypot(car.chassis.x - x5, car.chassis.y - y5) < 0.01, 'car drifted');
  assert.ok(Math.abs(car.chassis.angle) < 0.02, 'car is tilted');
});

// ------------------------------------------------------------------ 4
function slopeWorld(deg, groundFriction) {
  const w = new World();
  const th = deg * Math.PI / 180, t = Math.tan(th);
  w.addPolyline([{ x: -60, y: 60 * t }, { x: 60, y: -60 * t }], { friction: groundFriction });
  return { w, th, nx: Math.sin(th), ny: Math.cos(th), dx: Math.cos(th), dy: -Math.sin(th) };
}

function boxOnSlope(deg) {
  const s = slopeWorld(deg, 0.5);
  const box = s.w.createBody({ x: s.nx * 0.502, y: s.ny * 0.502, angle: -s.th });
  s.w.addShape(box, Polygon.box(0.5, 0.5, { friction: 1.0, density: 100 }));
  box.setMassFromShapes();
  return { ...s, box, along: () => box.x * s.dx + box.y * s.dy, vAlong: () => box.vx * s.dx + box.vy * s.dy };
}

test('4a. box holds on a slope below atan(μ) and slides with a = g(sinθ − μcosθ) above it', () => {
  const hold = boxOnSlope(20);
  run(hold.w, 0.5);
  const s0 = hold.along();
  run(hold.w, 3);
  assert.ok(Math.abs(hold.along() - s0) < 0.02, `box crept ${(hold.along() - s0).toFixed(4)} m on 20°`);

  const slide = boxOnSlope(30);
  run(slide.w, 0.5);
  const v0 = slide.vAlong();
  run(slide.w, 2);
  const a = (slide.vAlong() - v0) / 2;
  const th = Math.PI / 6, expected = G * (Math.sin(th) - 0.5 * Math.cos(th));
  assert.ok(Math.abs(a - expected) / expected < 0.05, `a=${a.toFixed(3)} expected ${expected.toFixed(3)}`);
});

test('4b. car with locked wheels holds below atan(μ) and slides above it', () => {
  const place = deg => {
    const s = slopeWorld(deg, 0.5);
    const car = driveCar(s.w, STARTER, s.nx * (RIDE_HEIGHT + 0.03), s.ny * (RIDE_HEIGHT + 0.03), -s.th);
    car.input.handbrake = true;
    return { ...s, car, along: () => car.chassis.x * s.dx + car.chassis.y * s.dy };
  };
  const hold = place(20);
  stepCar(hold.w, hold.car, 1);
  const s0 = hold.along();
  stepCar(hold.w, hold.car, 3);
  assert.ok(Math.abs(hold.along() - s0) < 0.03, `car crept ${(hold.along() - s0).toFixed(4)} m on 20°`);

  const slide = place(35);
  stepCar(slide.w, slide.car, 1);
  const s1 = slide.along();
  stepCar(slide.w, slide.car, 3);
  assert.ok(slide.along() - s1 > 1, `car slid only ${(slide.along() - s1).toFixed(3)} m on 35°`);
});

// ------------------------------------------------------------------ 5
test('5a. energy never grows: ball rolling over hills', () => {
  const w = new World();
  hills(w, { friction: 1.0 });
  const b = ball(w, 0, 2 * Math.sin(0) + 0.3 + 1, 0.3, { friction: 0.8, density: 50 });
  b.vx = 10; // enough to roll over the 2 m crests (rolling ball: KE = 0.7·m·v²)
  const e0 = w.energy(), tol = 0.005 * b.mass * G * 4;
  let worst = -Infinity;
  run(w, 60, () => { worst = Math.max(worst, w.energy() - e0); });
  assert.ok(worst <= tol, `energy rose by ${worst.toFixed(3)} J (tolerance ${tol.toFixed(3)})`);
  assert.ok(b.x > 20, 'ball should have rolled a good distance');
});

test('5b. energy never grows: car coasting over hills', () => {
  const w = new World();
  hills(w);
  const y = 2 * Math.sin(10 / 6);
  const car = driveCar(w, STARTER, 10, y + RIDE_HEIGHT + 0.3, Math.atan(Math.cos(10 / 6) / 3));
  stepCar(w, car, 1); // let the suspension settle
  for (const b of car.bodies) b.vx += 8;
  let m = 0; for (const b of car.bodies) m += b.mass;
  const e0 = w.energy(), tol = 0.005 * m * G * 4;
  let worst = -Infinity;
  stepCar(w, car, 30, () => { worst = Math.max(worst, w.energy() - e0); });
  assert.equal(car.state, 'driving');
  assert.ok(worst <= tol, `energy rose by ${worst.toFixed(1)} J (tolerance ${tol.toFixed(1)})`);
});

test('5c. restitution: bounce height ≈ e²·h', () => {
  const w = new World();
  w.addPolyline([{ x: -10, y: 0 }, { x: 10, y: 0 }], { restitution: 0.5 });
  const b = ball(w, 0, 2.2, 0.2, { restitution: 0.5 });
  let bounced = false, peak = 0;
  run(w, 3, () => {
    if (!bounced && b.vy > 0) bounced = true;
    if (bounced) peak = Math.max(peak, b.y - 0.2);
  });
  assert.ok(Math.abs(peak - 0.5) / 0.5 < 0.1, `bounce peak ${peak.toFixed(3)} expected 0.5`);
});

// ------------------------------------------------------------------ 6
function angularMomentum(bodies) {
  let m = 0, cx = 0, cy = 0, vx = 0, vy = 0;
  for (const b of bodies) { m += b.mass; cx += b.mass * b.x; cy += b.mass * b.y; vx += b.mass * b.vx; vy += b.mass * b.vy; }
  cx /= m; cy /= m; vx /= m; vy /= m;
  let L = 0, scale = 0;
  for (const b of bodies) {
    L += b.inertia * b.w + b.mass * ((b.x - cx) * (b.vy - vy) - (b.y - cy) * (b.vx - vx));
    scale += Math.abs(b.inertia * b.w);
  }
  return { L, scale };
}

test('6. in the air, gas tilts the nose up and brake tilts it down (reaction torque)', () => {
  const w = new World();
  const car = driveCar(w, { ...STARTER, airControl: 0 }, 0, 200);
  let maxDrift = 0, maxScale = 0;
  const check = () => {
    const { L, scale } = angularMomentum(car.bodies);
    maxDrift = Math.max(maxDrift, Math.abs(L)); maxScale = Math.max(maxScale, scale);
  };
  car.input.gas = true;
  stepCar(w, car, 0.3, check);
  assert.ok(car.chassis.w > 0.2, `chassis spin ${car.chassis.w.toFixed(3)} should be > 0 (nose up)`);
  assert.ok(car.wheels.every(wh => wh.body.w < -10), 'wheels should spin forward (clockwise)');
  const wAfterGas = car.chassis.w;

  car.input.gas = false; car.input.brake = true;
  stepCar(w, car, 0.3, check);
  assert.ok(car.chassis.w < wAfterGas - 0.2, 'brake should rotate the nose down');
  // No external torque in free fall → total angular momentum stays ~0.
  assert.ok(maxDrift < 0.02 * maxScale, `angular momentum drift ${maxDrift.toFixed(2)} vs scale ${maxScale.toFixed(1)}`);
});

// ------------------------------------------------------------------ 7
test('7. determinism: same inputs give the same result', () => {
  const simulate = () => {
    const w = new World();
    hills(w);
    const car = driveCar(w, STARTER, 0, 2 * Math.sin(0) + RIDE_HEIGHT + 0.3, Math.atan(1 / 3));
    stepCar(w, car, 10, t => {
      car.input.gas = t < 3 || t > 5;
      car.input.brake = t > 4 && t <= 5;
    });
    return car.bodies.map(b => [b.x, b.y, b.angle, b.vx, b.vy, b.w]);
  };
  assert.deepEqual(simulate(), simulate());
});

// ------------------------------------------------------------------ 8
test('8. upside-down car explodes; hard upright landing does not', () => {
  const w = new World();
  w.addPolyline([{ x: -50, y: 0 }, { x: 50, y: 0 }]);
  const car = driveCar(w, STARTER, 0, 1.3, Math.PI);
  let explosions = 0;
  car.onExplode = () => explosions++;
  stepCar(w, car, 2);
  assert.equal(car.state, 'exploded');
  assert.equal(explosions, 1);
  assert.equal(w.joints.length, 0, 'wheels should come off');

  const w2 = new World();
  w2.addPolyline([{ x: -50, y: 0 }, { x: 50, y: 0 }]);
  const car2 = driveCar(w2, STARTER, 0, RIDE_HEIGHT + 3);
  stepCar(w2, car2, 3);
  assert.equal(car2.state, 'driving');
});

// ------------------------------------------------------------------ sanity
test('sanity: starter car accelerates on flat ground and stays upright', () => {
  const w = new World();
  w.addPolyline([{ x: -10, y: 0 }, { x: 2000, y: 0 }]);
  const car = driveCar(w);
  car.input.gas = true;
  let maxTilt = 0, v5 = 0;
  stepCar(w, car, 15, t => {
    maxTilt = Math.max(maxTilt, Math.abs(car.chassis.angle));
    if (Math.abs(t - 5) < DT / 2) v5 = car.forwardSpeed;
  });
  assert.ok(v5 > 10, `speed after 5 s: ${v5.toFixed(2)} m/s`);
  assert.ok(car.forwardSpeed < 19, `top speed ${car.forwardSpeed.toFixed(2)} m/s`);
  assert.ok(maxTilt < 0.5, `wheelie angle ${maxTilt.toFixed(3)} rad`);
});
