// The player's car: a chassis and two wheels joined by spring suspensions.
// Driving works through the wheel-joint motors, so every torque on a wheel
// pushes the chassis the opposite way (gas lifts the nose, brake dips it).

import { Circle, Polygon } from '../physics/shapes.js';
import { GROUND, LOOP_A, CAR } from './layers.js';
import { surfaceOf } from './surfaces.js';
import { LANDING } from '../cars/specs.js';

const AIR_DENSITY = 1.2;      // kg/m³
const UPSIDE_DOWN_COS = -0.5; // more than 120° from upright
const UPSIDE_DOWN_TIME = 0.3; // s lying upside down before exploding

const BEVEL = 0.12;            // m cut off the lowest body corners (rounded bumpers)

// Unsticking hop: gas and brake pressed together while (nearly) stopped and touching something
// throws the car up along its own up axis, and towards a wall it is pushed against (so it can climb
// onto the obstacle). Along the chassis axis and with no forward push on open ground, so on a slope it
// pushes away from the slope: hopping cannot get a car up a climb it is too weak for.
export const HOP = { speed: 5, wallPush: 4, maxSpeed: 1.5, cooldown: 1.2 }; // m/s, m/s, |forward speed| m/s, s

let nextGroup = 1;

// Cuts the corners of a convex polygon's lowest edge, so a bottomed-out chassis
// slides along curved track (loops) instead of digging a square corner into it.
function bevelBottom(verts) {
  const low = Math.min(...verts.map(v => v.y));
  const out = [];
  verts.forEach((v, i) => {
    if (v.y - low > 1e-6) { out.push(v); return; }
    const toward = q => {
      const dx = q.x - v.x, dy = q.y - v.y, d = Math.hypot(dx, dy), k = Math.min(BEVEL, d / 3) / d;
      return { x: v.x + dx * k, y: v.y + dy * k };
    };
    out.push(toward(verts[(i + verts.length - 1) % verts.length]), toward(verts[(i + 1) % verts.length]));
  });
  return out;
}

export class Car {
  constructor(world, spec, x, y, angle = 0) {
    this.world = world;
    this.spec = spec;
    this.state = 'driving'; // 'driving' | 'exploded'
    this.input = { gas: false, brake: false, handbrake: false };
    this.onExplode = null;
    this.upsideDownTime = 0;
    this.hopTimer = 0;      // s until the next hop is allowed
    this.bothHeld = false;  // gas and brake were both held last step (a hop needs a fresh press)
    this.hopWall = 0;       // ±1 while a hop waits to push the car over the wall it started against
    this.onHop = null;
    this.air = null;        // chassis velocity on the last airborne step { vx, vy }, or null on the ground
    this.hardest = 0;       // hardest landing so far (m/s into the ground)
    this.landed = null;     // a landing in this very step: { speed, on: body }
    const group = -(nextGroup++); // car parts never collide with each other
    const filter = { group, category: CAR, mask: GROUND | LOOP_A };

    const chassis = world.createBody({ x, y, angle, userData: { car: this, part: 'chassis' } });
    let area = 0, inertia = 0;
    const lowest = Math.min(...spec.body.flat().map(v => v.y));
    for (const raw of spec.body) {
      const verts = raw.some(v => v.y === lowest) ? bevelBottom(raw) : raw;
      const p = world.addShape(chassis, new Polygon(verts, { friction: 0.5, ...filter }));
      const md = p.massData();
      area += md.mass; inertia += md.inertia; // density 1 → mass = area
    }
    chassis.setMass(spec.mass, inertia * spec.mass / area);
    this.roof = world.addShape(chassis, new Polygon(spec.roof, { isSensor: true, ...filter }));
    this.chassis = chassis;

    this.wheels = spec.wheels.map(w => {
      const p = chassis.toWorld(w.x, w.y);
      const body = world.createBody({ x: p.x, y: p.y, angle, userData: { car: this, part: 'wheel' } });
      world.addShape(body, new Circle(w.radius, { friction: spec.grip, restitution: 0.1, ...filter }));
      body.setMass(w.mass, 0.5 * w.mass * w.radius * w.radius);
      const joint = world.addWheelJoint({
        bodyA: chassis, bodyB: body,
        anchorA: { x: w.x, y: w.y }, axis: { x: 0, y: -1 },
        ...spec.suspension,
      });
      return { body, joint, radius: w.radius, drive: w.drive };
    });
  }

  // Which terrain layers the car collides with (all shapes, incl. the roof sensor).
  setMask(mask) {
    for (const b of this.bodies) for (const s of b.shapes) s.mask = mask;
  }

  get bodies() { return [this.chassis, ...this.wheels.map(w => w.body)]; }

  // Speed along the car's forward axis (m/s, negative = reversing).
  get forwardSpeed() {
    const c = this.chassis;
    return c.vx * c.cos + c.vy * c.sin;
  }

  get wheelsOnGround() { return this.wheels.filter(w => w.body.contacts.length > 0).length; }

  get airborne() { return this.wheelsOnGround === 0 && this.chassis.contacts.length === 0; }

  // Call once per fixed physics step, before world.step(dt).
  update(dt) {
    this.landed = null;
    if (this.state !== 'driving') return;
    if (this.touchesDeadly()) return this.explode('lava');
    this.checkUpsideDown(dt);
    if (this.state !== 'driving') return;
    this.checkLanding();
    if (this.state !== 'driving') return;

    const { engine } = this.spec, input = this.input;
    const fwd = this.forwardSpeed;
    this.hop(dt, fwd);
    this.hopOver();
    for (const w of this.wheels) {
      const j = w.joint;
      // Relative wheel spin; rolling forward is clockwise (negative).
      const spin = w.body.w - this.chassis.w;
      this.softGround(w, spin, dt);
      if (input.handbrake || (input.brake && fwd > 0.5)) {
        j.motorSpeed = 0; j.maxMotorTorque = engine.brakeTorque;
      } else if (input.gas && w.drive) {
        // Torque falls off with wheel speed (simple engine curve).
        const load = Math.min(1, Math.abs(spin) / engine.maxWheelSpeed);
        j.motorSpeed = -engine.maxWheelSpeed;
        j.maxMotorTorque = engine.torque * (1 - 0.6 * load);
      } else if (input.brake && w.drive) {
        j.motorSpeed = engine.reverseSpeed; j.maxMotorTorque = engine.torque * 0.6;
      } else {
        // Coasting: rolling resistance C·N·r plus engine braking.
        let n = 0;
        for (const c of w.body.contacts) for (const p of c.points) n += p.normalImpulse;
        j.motorSpeed = 0;
        j.maxMotorTorque = this.spec.rollingResistance * (n / dt) * w.radius + (w.drive ? engine.engineBrake : 0);
      }
    }

    const c = this.chassis;
    // Aerodynamic drag F = −½ρ·CdA·|v|·v
    const speed = Math.hypot(c.vx, c.vy);
    const k = 0.5 * AIR_DENSITY * this.spec.dragArea * speed;
    c.applyForce(-k * c.vx, -k * c.vy);

    // Air control: gas rotates nose-up (counter-clockwise), brake nose-down.
    const dir = input.gas ? 1 : input.brake ? -1 : 0;
    if (dir && this.airborne && dir * c.w < this.spec.maxAirSpin) c.applyTorque(dir * this.spec.airControl);
  }

  hop(dt, fwd) {
    this.hopTimer = Math.max(0, this.hopTimer - dt);
    const both = this.input.gas && this.input.brake && !this.input.handbrake;
    const fresh = both && !this.bothHeld;
    this.bothHeld = both;
    const touching = this.wheelsOnGround > 0 || this.chassis.contacts.length > 0;
    if (!fresh || this.hopTimer > 0 || !touching || Math.abs(fwd) > HOP.maxSpeed) return;
    const c = this.chassis, ux = -c.sin, uy = c.cos;
    for (const b of this.bodies) { b.vx += ux * HOP.speed; b.vy += uy * HOP.speed; }
    for (const w of this.wheels) w.body.w = c.w; // the brake is down too: wheels stop spinning (a spinning wheel on a wall kicks the car back)
    this.hopWall = this.wallSide();
    this.hopTimer = HOP.cooldown;
    this.onHop?.(this);
  }

  // The push towards the wall comes near the top of the hop (vy < 2 m/s: ~1 m up), once the car is
  // clear of the wall: pushing into the wall earlier would let its friction eat the hop.
  hopOver() {
    if (!this.hopWall) return;
    if (this.chassis.vy <= 0 || HOP.cooldown - this.hopTimer > 0.8) { this.hopWall = 0; return; }
    if (this.chassis.vy > 2 || this.wallSide() !== 0) return;
    for (const b of this.bodies) b.vx += this.hopWall * HOP.wallPush;
    this.hopWall = 0;
  }

  // +1 / −1 when a near-vertical surface pushes the car back / forward (a wall in front / behind), else 0.
  wallSide() {
    for (const b of this.bodies) {
      for (const k of b.contacts) {
        const s = k.bodyB === b ? 1 : -1, nx = s * k.nx, ny = s * k.ny; // normal pushing into the car
        if (Math.abs(ny) < 0.5) return nx < 0 ? 1 : -1;
      }
    }
    return 0;
  }

  // Soft ground (sand, snow) brakes the wheel: rolling resistance C·N·r against its spin,
  // faded out near standstill so it never spins the wheel backwards.
  softGround(w, spin, dt) {
    let t = 0;
    for (const c of w.body.contacts) {
      const roll = surfaceOf(c.shapeA)?.roll ?? surfaceOf(c.shapeB)?.roll ?? 0;
      if (!roll) continue;
      let n = 0;
      for (const p of c.points) n += p.normalImpulse;
      t += roll * (n / dt) * w.radius;
    }
    if (t) w.body.applyTorque(-t * Math.max(-1, Math.min(1, spin)));
  }

  // Landing speed: the chassis velocity on its last airborne step, relative to what it lands on,
  // along the ground normal. Only ground-like surfaces count (normal > 60° up): hitting a wall is not a landing.
  checkLanding() {
    if (this.airborne) { this.air = { vx: this.chassis.vx, vy: this.chassis.vy }; return; }
    if (!this.air) return;
    let best = null;
    for (const b of this.bodies) {
      for (const k of b.contacts) {
        const s = k.bodyB === b ? 1 : -1, nx = s * k.nx, ny = s * k.ny, g = k.bodyB === b ? k.bodyA : k.bodyB;
        if (ny > 0.5 && (!best || ny > best.ny)) best = { nx, ny, g };
      }
    }
    const v = this.air;
    this.air = null;
    if (!best) return;
    const vx = v.vx - best.g.vx, vy = v.vy - best.g.vy;
    // A normal against the motion is a lip or a step face met head-on: count only the drop.
    const nx = best.nx * vx < 0 ? 0 : best.nx, ny = nx ? best.ny : 1;
    const speed = -(vx * nx + vy * ny);
    this.landed = { speed, on: best.g };
    this.hardest = Math.max(this.hardest, speed);
    if (speed > (this.spec.maxLanding ?? LANDING.base)) return this.explode('landing');
    if (speed > LANDING.soak) this.soak(nx, ny, best.g);
  }

  // A landing the car survives is soaked up by the suspension: what is left of the fall (over
  // LANDING.soak m/s) and the spin the impact gave it go, so a hard landing does not bounce the car over.
  soak(nx, ny, g) {
    for (const b of this.bodies) {
      const vn = (b.vx - g.vx) * nx + (b.vy - g.vy) * ny;
      if (vn < -LANDING.soak) { b.vx += (-LANDING.soak - vn) * nx; b.vy += (-LANDING.soak - vn) * ny; }
    }
    this.chassis.w = Math.max(-1, Math.min(1, this.chassis.w));
  }

  touchesDeadly() {
    return this.bodies.some(b => b.contacts.some(c => surfaceOf(c.shapeA)?.deadly || surfaceOf(c.shapeB)?.deadly));
  }

  checkUpsideDown(dt) {
    if (this.roof.touching.length > 0) return this.explode();
    // With a wheel on the track it is not lying there: it is driving round the top of a loop with its belly scraping.
    if (this.chassis.contacts.length > 0 && this.wheelsOnGround === 0 && this.chassis.cos < UPSIDE_DOWN_COS) {
      this.upsideDownTime += dt;
      if (this.upsideDownTime >= UPSIDE_DOWN_TIME) this.explode();
    } else {
      this.upsideDownTime = 0;
    }
  }

  explode(cause = 'crash') {
    if (this.state === 'exploded') return;
    this.state = 'exploded';
    this.cause = cause;
    const c = this.chassis;
    for (const w of this.wheels) {
      this.world.removeJoint(w.joint);
      const side = Math.sign((w.body.x - c.x) || 1);
      w.body.vx += side * 4; w.body.vy += 6; w.body.w += side * -10;
    }
    c.vy += 5; c.w += (c.w >= 0 ? 1 : -1) * 4;
    this.onExplode?.(this);
  }
}
