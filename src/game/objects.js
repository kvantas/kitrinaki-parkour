// Level objects: moving platforms, seesaws, crumbling bridges, boost pads and springs.
// Each object is created from its level definition and updated once per physics
// step before world.step(). Bodies carry userData.kind so the renderer can draw them.
//
//   { type: 'platform', x, y, w = 6, dx = 0, dy = 0, period = 4, phase = 0, surface = 'metal' }
//       kinematic slab, top surface at height y, left edge at x; glides to (x+dx, y+dy) and back
//   { type: 'seesaw',   x, len = 10, height = 1.2, mass = 200 }
//       plank on a pivot `height` above the ground at its middle; starts with the left end down
//   { type: 'bridge',   x, len, planks = round(len / 1.5), delay = 0.35, fall = 12 }
//       planks across a pit at the height of its left edge. The first touch starts a collapse that runs along
//       the bridge from there at `fall` m/s, `delay` s behind the car: whoever is slower goes down with it
//       (levels/tuned.js has the speed for each bridge, from what a car of that world can do)
//   { type: 'rope',     x, len, sag = 5 % of len }
//       rope bridge of loose timbers across a pit: sways, sinks and tips under the wheels (ropebridge.js)
//   { type: 'boost',    x, len = 4, accel = 12, maxSpeed = 28 }
//       pushes the car forward (m/s²) while a wheel is on it, up to maxSpeed (m/s)
//   { type: 'spring',   x, len = 2, speed = 12 }
//       launches the car: sets its speed away from the ground to `speed` (m/s)
//   { type: 'elevator', x, w = 6, rise = (ledge − edge), wait = 0.4, speed = 2.5, hold = 1.2, surface = 'metal' }
//       lift in a pit (a 'gap' piece of length w whose far side is higher): waits level with the
//       near edge, goes up `rise` m once the car has been on it `wait` s, comes back down after the
//       car has been off it for `hold` s
//   { type: 'piston',   x, w = 4, speed = 11, stroke = 1, delay = 0.35 }
//       launch button: a slab filling a pit at ground height; `delay` s after both wheels are on it,
//       the car is thrown straight up at `speed` m/s (h = v²/2g) and the slab shoots up `stroke` m
//   { type: 'drawbridge', x, len, button, time = 3, open = 0 }
//       a road plate that slides out across a level pit (x … x+len) once a wheel presses the button
//       at x = button; with open > 0 it slides back `open` s after it is fully out
//   { type: 'hold',     x, len, button, plate = 5, time = 1.6, hold = 1, raise = 3 }
//       a deck hinged at the far side of a level pit, standing up. It comes down (in `time` s) only while a wheel
//       is on the pressure plate of `plate` m around x = button; `hold` s after the car leaves the plate it
//       goes up again (in `raise` s)
//   { type: 'gate',     x, kind: 'jump' | 'climb' | 'drop', need: 'engine' | 'grip' | 'suspension', level, len = 60, watch = x }
//       upgrade sign: the obstacle in the next `len` m needs that upgrade on the Κιτρινάκι
//       (tests/levels.test.js proves level passes and level − 1 fails). No physics; rolling back
//       or crashing past `watch` counts as failing it (for the hint). Built by levels/gates.js.

import { Polygon } from '../physics/shapes.js';
import { GROUND, CAR } from './layers.js';
import { groundAt } from './terrain.js';
import { surfaceOpts } from './surfaces.js';
import { RopeBridge } from './ropebridge.js';

const THICK = 0.4;        // slab / plank thickness (m)
const SPRING_COOLDOWN = 1; // s

const slab = (world, body, hw, surface, extra = {}) =>
  world.addShape(body, Polygon.box(hw, THICK / 2, { ...surfaceOpts(surface), category: GROUND, mask: GROUND | CAR, ...extra }));

const carOn = body => body.contacts.some(c => c.bodyA.userData?.car || c.bodyB.userData?.car);
const touches = (a, b) => a.contacts.some(c => c.bodyA === b || c.bodyB === b);

// Kinematic body: the velocity that puts it exactly at (x, y) at the end of this step.
const moveTo = (b, x, y, dt) => { b.vx = (x - b.x) / dt; b.vy = (y - b.y) / dt; };

// x-range test for the car's wheels that touch something.
const wheelsIn = (car, x0, x1) => car.wheels.filter(w => w.body.contacts.length && w.body.x >= x0 && w.body.x <= x1);

class Platform {
  constructor(world, d) {
    this.d = { w: 6, dx: 0, dy: 0, period: 4, phase: 0, surface: 'metal', ...d };
    this.vertical = !!this.d.dy; // a lift (the bot waits for it), not a ferry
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
    this.lag = pw / (d.fall ?? 12);   // s from one plank to the next
    this.first = -1;                  // the plank touched first …
    this.clock = 0;                   // … and the time since
    this.killY = terrain.killY;
    this.world = world;
    this.planks = Array.from({ length: n }, (_, i) => {
      const body = world.createBody({ type: 'kinematic', x: d.x + pw * (i + 0.5), y: top - THICK / 2, userData: { kind: 'plank', w: pw - 0.06 } });
      slab(world, body, (pw - 0.06) / 2, 'wood', { density: 40 });
      return { body, cracked: false };
    });
  }

  update(dt, run) {
    if (this.first < 0) this.first = this.planks.findIndex(p => carOn(p.body));
    else this.clock += dt;
    for (const [i, p] of this.planks.entries()) {
      const b = p.body, left = this.delay + Math.abs(i - this.first) * this.lag - this.clock;
      if (this.first < 0 || b.type === 'dynamic') continue;
      if (!p.cracked && left < this.delay) { p.cracked = true; run.events.push({ type: 'crumble', x: b.x, y: b.y }); }
      if (left <= 0) {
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

// Lift that waits at the bottom of a shaft and only moves while it is used.
class Elevator {
  constructor(world, terrain, d) {
    const top = groundAt(terrain, d.x - 0.05).y, w = d.w ?? 6;
    const rise = d.rise ?? groundAt(terrain, d.x + w + 0.05).y - top;
    this.d = { wait: 0.4, speed: 2.5, hold: 1.2, ...d, w, rise };
    this.vertical = true;
    this.y0 = top - THICK / 2;
    this.body = world.createBody({ type: 'kinematic', x: d.x + w / 2, y: this.y0, userData: { kind: 'elevator', w, rise, surface: d.surface ?? 'metal' } });
    slab(world, this.body, w / 2, d.surface ?? 'metal');
    this.state = 'down'; // 'down' | 'up' | 'top' | 'return'
    this.h = 0; this.timer = 0;
  }

  update(dt, run) {
    const { rise, speed, wait, hold } = this.d, on = carOn(this.body);
    // Gentle start and stop: speed limited by √(2·a·distance) at both ends.
    const v = dist => Math.min(speed, 0.4 + Math.sqrt(2 * 3 * Math.max(0, dist)));
    if (this.state === 'down') {
      this.timer = on ? this.timer + dt : 0;
      if (this.timer >= wait) { this.state = 'up'; run.events.push({ type: 'lift', x: this.body.x, y: this.body.y }); }
    } else if (this.state === 'up') {
      this.h = Math.min(rise, this.h + v(Math.min(this.h, rise - this.h)) * dt);
      if (this.h >= rise) { this.state = 'top'; this.timer = 0; }
    } else if (this.state === 'top') {
      this.timer = on ? 0 : this.timer + dt;
      if (!on && this.timer >= hold) this.state = 'return'; // hold = 0: sinks the moment the car is off
    } else {
      this.h = Math.max(0, this.h - v(Math.min(this.h, rise - this.h)) * dt);
      if (this.h <= 0) { this.state = 'down'; this.timer = 0; }
    }
    moveTo(this.body, this.body.x, this.y0 + this.h, dt);
  }
}

// Launch button: a slab in a pit that throws the car straight up.
class Piston {
  constructor(world, terrain, d) {
    this.d = { w: 4, speed: 11, stroke: 1, delay: 0.35, ...d };
    const top = groundAt(terrain, d.x - 0.05).y, { w } = this.d;
    this.y0 = top - THICK / 2;
    this.body = world.createBody({ type: 'kinematic', x: d.x + w / 2, y: this.y0, userData: { kind: 'piston', w } });
    slab(world, this.body, w / 2, 'metal');
    this.state = 'ready'; // 'ready' | 'armed' | 'firing' | 'up' | 'back'
    this.h = 0; this.timer = 0;
  }

  update(dt, run) {
    const { speed, stroke, delay } = this.d, car = run.car, b = this.body;
    if (this.state === 'ready') {
      if (car.state === 'driving' && car.wheels.every(w => touches(w.body, b))) {
        this.state = 'armed'; this.timer = 0;
        run.events.push({ type: 'click', x: b.x, y: b.y });
      }
    } else if (this.state === 'armed') {
      this.timer += dt;
      if (this.timer >= delay) {
        this.state = 'firing';
        run.events.push({ type: 'piston', x: b.x, y: b.y });
        // The whole car leaves level at `speed`, like off a spring pad: a pushing slab would pitch a
        // tall or softly sprung car and each car (and suspension upgrade) would fly differently.
        if (car.state === 'driving' && car.wheels.some(w => touches(w.body, b))) {
          for (const body of car.bodies) body.vy = Math.max(body.vy, speed);
          car.chassis.w = 0;
        }
      }
    } else if (this.state === 'firing') {
      // The slab follows the car up at the same speed (so it is seen to push) and stops after `stroke` m.
      this.h = Math.min(stroke, this.h + speed * dt);
      if (this.h >= stroke) { this.state = 'up'; this.timer = 0; }
    } else if (this.state === 'up') {
      this.timer += dt;
      if (this.timer >= 0.6) this.state = 'back';
    } else {
      this.h = Math.max(0, this.h - 1.5 * dt);
      if (this.h <= 0) this.state = 'ready';
    }
    moveTo(b, b.x, this.y0 + this.h, dt);
  }
}

// Road plate that slides out over a pit when its button is pressed.
class Drawbridge {
  constructor(world, terrain, d) {
    this.d = { time: 3, open: 0, ...d };
    const top = groundAt(terrain, d.x - 0.05).y, w = d.len + 0.6;
    this.y = top - THICK / 2;
    this.x0 = d.x - w / 2;            // pulled in: flush with the road before the pit
    this.x1 = d.x + d.len / 2;        // out: 0.3 m onto both edges
    this.body = world.createBody({ type: 'kinematic', x: this.x0, y: this.y, userData: { kind: 'drawbridge', w } });
    slab(world, this.body, w / 2, 'metal');
    this.p = 0;           // 0 = in, 1 = out
    this.dir = 0;         // +1 sliding out, −1 sliding in
    this.pressed = false; this.timer = 0;
  }

  get ready() { return this.p >= 1; }

  update(dt, run) {
    const { button, time, open } = this.d, car = run.car;
    if (!this.pressed && car.state === 'driving' && car.wheels.some(w => w.body.contacts.length && Math.abs(w.body.x - button) < 0.8)) {
      this.pressed = true; this.dir = 1;
      run.events.push({ type: 'click', x: button, y: groundAt(run.terrain, button).y });
    }
    this.p = Math.max(0, Math.min(1, this.p + this.dir * dt / time));
    if (this.p >= 1 && this.dir > 0) { this.dir = 0; this.timer = 0; }
    if (this.p >= 1 && open > 0 && (this.timer += dt) >= open) this.dir = -1;
    if (this.p <= 0 && this.dir < 0) { this.dir = 0; this.pressed = false; }
    moveTo(this.body, this.x0 + (this.x1 - this.x0) * this.p, this.y, dt);
  }
}

// Bridge that is only down while its plate is pressed. The deck turns about its far end, so a car that made
// it onto the deck is tipped towards the far side when it goes up.
const HOLD_ANGLE = 1.15; // rad it stands up
class HoldBridge {
  constructor(world, terrain, d) {
    this.d = { plate: 5, time: 1.6, hold: 1, raise: 3, ...d };
    this.hinge = { x: d.x + d.len, y: groundAt(terrain, d.x - 0.05).y };
    this.w = d.len + 0.3;               // 0.3 m onto the near edge
    this.p = 0;                         // 0 = up, 1 = down
    this.away = Infinity;               // s since a wheel was last on the plate
    this.pressed = false;
    const at = this.place();
    this.body = world.createBody({ type: 'kinematic', ...at, userData: { kind: 'hold', w: this.w } });
    slab(world, this.body, this.w / 2, 'metal');
    this.body.updateTransform();
  }

  get ready() { return this.p >= 1; }

  place() {
    const k = 1 - this.p, a = -HOLD_ANGLE * k * k * (3 - 2 * k), cos = Math.cos(a), sin = Math.sin(a);
    const lx = -this.w / 2, ly = -THICK / 2;
    return { x: this.hinge.x + lx * cos - ly * sin, y: this.hinge.y + lx * sin + ly * cos, angle: a };
  }

  update(dt, run) {
    const { button, plate, time, hold, raise } = this.d, car = run.car;
    const on = car.state === 'driving' && wheelsIn(car, button - plate / 2, button + plate / 2).length > 0;
    if (on !== this.pressed) run.events.push({ type: 'click', x: button, y: groundAt(run.terrain, button).y });
    if (on && !this.pressed && this.p < 1) run.events.push({ type: 'lift', x: this.hinge.x, y: this.hinge.y });
    this.pressed = on;
    this.away = on ? 0 : this.away + dt;
    if (on) this.p = Math.min(1, this.p + dt / time);
    else if (this.away > hold) this.p = Math.max(0, this.p - dt / raise);
    const to = this.place(), b = this.body;
    b.vx = (to.x - b.x) / dt; b.vy = (to.y - b.y) / dt; b.w = (to.angle - b.angle) / dt;
  }
}

// Upgrade sign before an obstacle. Remembers where the car failed, for the hint (see needs.js).
class Gate {
  constructor(d) { this.d = { len: 60, ...d }; this.failed = false; }

  inside(x) { return x >= this.d.x && x <= this.d.x + this.d.len; }

  update(dt, run) {
    const car = run.car, c = car.chassis;
    if (this.failed || !this.inside(c.x) || c.x < (this.d.watch ?? this.d.x)) return;
    // Lost in the zone, or rolling back down it.
    if (car.state !== 'driving' || (car.forwardSpeed < -1 && !car.airborne)) {
      this.failed = true;
      run.events.push({ type: 'gateFail', need: this.d.need, level: this.d.level, kind: this.d.kind ?? 'jump' });
    }
  }
}

export function createObjects(world, terrain, defs = []) {
  return defs.map(d => {
    switch (d.type) {
      case 'platform': return new Platform(world, d);
      case 'seesaw': return new Seesaw(world, terrain, d);
      case 'bridge': return new Bridge(world, terrain, d);
      case 'rope': return new RopeBridge(world, terrain, d);
      case 'boost': return new Boost(d);
      case 'spring': return new Spring(d);
      case 'elevator': return new Elevator(world, terrain, d);
      case 'piston': return new Piston(world, terrain, d);
      case 'drawbridge': return new Drawbridge(world, terrain, d);
      case 'hold': return new HoldBridge(world, terrain, d);
      case 'gate': return new Gate(d);
      default: throw new Error(`Unknown level object: ${d.type}`);
    }
  }).map((o, i) => Object.assign(o, { def: defs[i] }));
}
