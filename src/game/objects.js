// Level objects: moving platforms, seesaws, crumbling bridges, boost pads and springs.
// Each object is created from its level definition and updated once per physics
// step before world.step(). Bodies carry userData.kind so the renderer can draw them.
//
//   { type: 'platform', x, y, w = 6, dx = 0, dy = 0, period = 4, phase = 0, surface = 'metal' }
//       kinematic slab, top surface at height y, left edge at x; glides to (x+dx, y+dy) and back
//   { type: 'seesaw',   x, len = 10, height = 1.2, mass = 200 }
//       plank on a pivot `height` above the ground at its middle; starts with the left end down
//   { type: 'bridge',   x, len, planks = round(len / 1.5), delay = 0.35 }
//       planks across a pit at the height of its left edge; each falls `delay` s after the car touches it
//   { type: 'boost',    x, len = 4, accel = 12, maxSpeed = 28 }
//       pushes the car forward (m/s²) while a wheel is on it, up to maxSpeed (m/s)
//   { type: 'spring',   x, len = 2, speed = 12 }
//       launches the car: sets its speed away from the ground to `speed` (m/s)

import { Polygon } from '../physics/shapes.js';
import { GROUND, CAR } from './layers.js';
import { groundAt } from './terrain.js';
import { surfaceOpts } from './surfaces.js';

const THICK = 0.4;        // slab / plank thickness (m)
const SPRING_COOLDOWN = 1; // s

const slab = (world, body, hw, surface, extra = {}) =>
  world.addShape(body, Polygon.box(hw, THICK / 2, { ...surfaceOpts(surface), category: GROUND, mask: GROUND | CAR, ...extra }));

const carOn = body => body.contacts.some(c => c.bodyA.userData?.car || c.bodyB.userData?.car);

// x-range test for the car's wheels that touch something.
const wheelsIn = (car, x0, x1) => car.wheels.filter(w => w.body.contacts.length && w.body.x >= x0 && w.body.x <= x1);

class Platform {
  constructor(world, d) {
    this.d = { w: 6, dx: 0, dy: 0, period: 4, phase: 0, surface: 'metal', ...d };
    const { x, y, w } = this.d;
    this.x0 = x + w / 2; this.y0 = y - THICK / 2;
    this.body = world.createBody({ type: 'kinematic', x: this.x0, y: this.y0, userData: { kind: 'platform', w } });
    slab(world, this.body, w / 2, this.d.surface);
    this.place(this.body, 0);
  }

  offset(t) {
    const { dx, dy, period, phase } = this.d;
    const k = 0.5 * (1 - Math.cos(2 * Math.PI * (t / period + phase)));
    return { x: this.x0 + dx * k, y: this.y0 + dy * k };
  }

  place(b, t) { const p = this.offset(t); b.x = p.x; b.y = p.y; b.updateTransform(); }

  // Velocity that lands exactly on the path at the end of this step.
  update(dt, run) {
    const p = this.offset(run.world.time + dt), b = this.body;
    b.vx = (p.x - b.x) / dt; b.vy = (p.y - b.y) / dt;
  }
}

// Plank with tapered ends, so the end lying on the ground is a ramp, not a step.
const PLANK = 0.3, TAPER = 0.8;

class Seesaw {
  constructor(world, terrain, d) {
    const { x, len = 10, height = 1.2, mass = 200 } = d;
    const px = x + len / 2, py = groundAt(terrain, px).y + height;
    // Tilted until the lower corner of the left taper rests on the ground:
    // (h − TAPER)·sin θ + t·cos θ = height  →  θ = asin(height / R) − φ
    const lx = len / 2 - TAPER, R = Math.hypot(lx, PLANK / 2);
    const tilt = Math.asin(Math.min(0.95, height / R)) - Math.atan2(PLANK / 2, lx);
    this.body = world.createBody({ x: px, y: py, angle: tilt, userData: { kind: 'seesaw', len, thick: PLANK, taper: TAPER, pivot: { x: px, y: py } } });
    const h = len / 2, t = PLANK / 2;
    world.addShape(this.body, new Polygon([{ x: -h + TAPER, y: -t }, { x: h - TAPER, y: -t }, { x: h, y: t }, { x: -h, y: t }],
      { ...surfaceOpts('wood'), category: GROUND, mask: GROUND | CAR }));
    this.body.setMass(mass, mass * (len * len + PLANK * PLANK) / 12);
    this.body.updateTransform();
    world.addRevoluteJoint({ bodyA: world.ground, bodyB: this.body, anchorA: { x: px, y: py }, anchorB: { x: 0, y: 0 } });
  }

  update() {}
}

class Bridge {
  constructor(world, terrain, d) {
    const n = d.planks ?? Math.max(2, Math.round(d.len / 1.5));
    const top = groundAt(terrain, d.x - 0.05).y, pw = d.len / n;
    this.delay = d.delay ?? 0.35;
    this.killY = terrain.killY;
    this.world = world;
    this.planks = Array.from({ length: n }, (_, i) => {
      const body = world.createBody({ type: 'kinematic', x: d.x + pw * (i + 0.5), y: top - THICK / 2, userData: { kind: 'plank', w: pw - 0.06 } });
      slab(world, body, (pw - 0.06) / 2, 'wood', { density: 40 });
      return { body, timer: -1 };
    });
  }

  update(dt, run) {
    for (const p of this.planks) {
      const b = p.body;
      if (p.timer < 0 && carOn(b)) { p.timer = 0; run.events.push({ type: 'crumble', x: b.x, y: b.y }); }
      if (p.timer < 0 || b.type === 'dynamic') continue;
      p.timer += dt;
      if (p.timer >= this.delay) {
        b.type = 'dynamic';
        b.setMassFromShapes();
        b.w = (b.x % 2 < 1 ? 1 : -1) * 0.8; // a little tumble, same every run
      }
    }
    for (const p of this.planks) {
      if (p.body.y < this.killY - 10 && this.world.bodies.includes(p.body)) this.world.removeBody(p.body);
    }
  }
}

class Boost {
  constructor(d) { this.d = { len: 4, accel: 12, maxSpeed: 28, ...d }; this.on = false; }

  update(dt, run) {
    const { x, len, accel, maxSpeed } = this.d, car = run.car;
    const on = car.state === 'driving' && wheelsIn(car, x, x + len).length > 0;
    if (on && !this.on) run.events.push({ type: 'boost', x: car.chassis.x, y: car.chassis.y });
    this.on = on;
    if (!on || car.forwardSpeed >= maxSpeed) return;
    const c = car.chassis, f = accel * car.bodies.reduce((m, b) => m + b.mass, 0);
    c.applyForce(f * c.cos, f * c.sin);
  }
}

class Spring {
  constructor(d) { this.d = { len: 2, speed: 12, ...d }; this.cooldown = 0; }

  update(dt, run) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const { x, len, speed } = this.d, car = run.car;
    if (this.cooldown > 0 || car.state !== 'driving') return;
    const hit = wheelsIn(car, x, x + len)[0];
    if (!hit) return;
    // Launch along the ground normal under the wheel.
    const a = groundAt(run.terrain, hit.body.x).angle, nx = -Math.sin(a), ny = Math.cos(a);
    for (const b of car.bodies) {
      const vn = b.vx * nx + b.vy * ny;
      b.vx += (speed - vn) * nx; b.vy += (speed - vn) * ny;
    }
    this.cooldown = SPRING_COOLDOWN;
    run.events.push({ type: 'spring', x: hit.body.x, y: hit.body.y });
  }
}

export function createObjects(world, terrain, defs = []) {
  return defs.map(d => {
    switch (d.type) {
      case 'platform': return new Platform(world, d);
      case 'seesaw': return new Seesaw(world, terrain, d);
      case 'bridge': return new Bridge(world, terrain, d);
      case 'boost': return new Boost(d);
      case 'spring': return new Spring(d);
      default: throw new Error(`Unknown level object: ${d.type}`);
    }
  }).map((o, i) => Object.assign(o, { def: defs[i] }));
}
