// 2D rigid-body world: semi-implicit Euler integration, sequential-impulse
// contact solver with Coulomb friction, warm starting, and split impulses for
// penetration recovery (position fixes never add kinetic energy).

import { Body } from './body.js';
import { Segment, shouldCollide } from './shapes.js';
import { collideShapes, MARGIN } from './collide.js';
import { WheelJoint, RevoluteJoint } from './joints.js';

const SLOP = 0.005;            // allowed penetration (m)
const POSITION_BETA = 0.4;     // fraction of penetration fixed per step
const BOUNCE_THRESHOLD = 1.0;  // m/s; slower impacts do not bounce

const cross = (ax, ay, bx, by) => ax * by - ay * bx;

// Uniform grid for static shapes (terrain can be thousands of segments long).
class SpatialHash {
  constructor(cell) { this.cell = cell; this.cells = new Map(); this.stamp = 0; }
  key(ix, iy) { return (ix + 50000) * 100000 + (iy + 50000); }
  insert(s) {
    const c = this.cell;
    for (let ix = Math.floor(s.minX / c); ix <= Math.floor(s.maxX / c); ix++) {
      for (let iy = Math.floor(s.minY / c); iy <= Math.floor(s.maxY / c); iy++) {
        const k = this.key(ix, iy);
        let list = this.cells.get(k);
        if (!list) this.cells.set(k, list = []);
        list.push(s);
      }
    }
  }
  remove(s) {
    for (const list of this.cells.values()) {
      const i = list.indexOf(s);
      if (i >= 0) list.splice(i, 1);
    }
  }
  query(minX, minY, maxX, maxY, cb) {
    const c = this.cell, stamp = ++this.stamp;
    for (let ix = Math.floor(minX / c); ix <= Math.floor(maxX / c); ix++) {
      for (let iy = Math.floor(minY / c); iy <= Math.floor(maxY / c); iy++) {
        const list = this.cells.get(this.key(ix, iy));
        if (!list) continue;
        for (const s of list) {
          if (s._stamp === stamp) continue;
          s._stamp = stamp;
          if (s.maxX < minX || s.minX > maxX || s.maxY < minY || s.minY > maxY) continue;
          cb(s);
        }
      }
    }
  }
}

export class World {
  constructor(opts = {}) {
    this.gx = opts.gravity?.x ?? 0;
    this.gy = opts.gravity?.y ?? -9.81;
    this.iterations = opts.iterations ?? 10;
    this.frictionMix = opts.frictionMix ?? ((a, b) => a * b);
    this.bodies = [];
    this.joints = [];
    this.contacts = [];
    this.sensors = [];
    this.cache = new Map(); // warm-starting impulses from the previous step
    this.hash = new SpatialHash(2);
    this.time = 0;
    this.ground = this.createBody({ type: 'static' });
  }

  createBody(def) {
    const b = new Body(def);
    this.bodies.push(b);
    return b;
  }

  removeBody(b) {
    this.bodies.splice(this.bodies.indexOf(b), 1);
    for (const s of b.shapes) this.unregisterShape(s);
    this.joints = this.joints.filter(j => j.bodyA !== b && j.bodyB !== b);
  }

  addShape(body, shape) {
    shape.body = body;
    body.shapes.push(shape);
    shape.update(body);
    if (body.type === 'static') this.hash.insert(shape);
    if (shape.isSensor) this.sensors.push(shape);
    return shape;
  }

  unregisterShape(s) {
    if (s.body.type === 'static') this.hash.remove(s);
    if (s.isSensor) this.sensors.splice(this.sensors.indexOf(s), 1);
  }

  // Static one-sided polyline; the free side is on the left of the drawing
  // direction (draw terrain left→right). Returns the created segments.
  // opts.each(p, q), if given, adds options per segment (e.g. its material).
  addPolyline(points, opts = {}) {
    const segs = [];
    for (let i = 0; i + 1 < points.length; i++) {
      const p = points[i], q = points[i + 1];
      if (Math.hypot(q.x - p.x, q.y - p.y) < 1e-6) continue;
      const o = opts.each ? { ...opts, ...opts.each(p, q) } : opts;
      segs.push(this.addShape(this.ground, new Segment(p.x, p.y, q.x, q.y, o)));
    }
    for (let i = 0; i < segs.length; i++) {
      segs[i].prev = segs[i - 1] ?? (opts.closed ? segs[segs.length - 1] : null);
      segs[i].next = segs[i + 1] ?? (opts.closed ? segs[0] : null);
    }
    return segs;
  }

  addWheelJoint(def) { const j = new WheelJoint(def); this.joints.push(j); return j; }
  addRevoluteJoint(def) { const j = new RevoluteJoint(def); this.joints.push(j); return j; }
  removeJoint(j) { const i = this.joints.indexOf(j); if (i >= 0) this.joints.splice(i, 1); }

  // ---------------------------------------------------------------- step
  step(dt) {
    const bodies = this.bodies;

    // 1. Integrate velocities (gravity, forces, damping)
    for (const b of bodies) {
      if (b.type !== 'dynamic') continue;
      b.vx += dt * (this.gx * b.gravityScale + b.fx * b.invMass);
      b.vy += dt * (this.gy * b.gravityScale + b.fy * b.invMass);
      b.w += dt * b.torque * b.invInertia;
      if (b.linearDamping) { const k = 1 / (1 + dt * b.linearDamping); b.vx *= k; b.vy *= k; }
      if (b.angularDamping) b.w *= 1 / (1 + dt * b.angularDamping);
      b.fx = 0; b.fy = 0; b.torque = 0;
    }

    // 2. Find contacts at the current positions
    this.collide(dt);

    // 3. Solve constraints
    for (const j of this.joints) j.prepare(dt);
    for (const c of this.contacts) this.prepareContact(c, dt);
    for (let it = 0; it < this.iterations; it++) {
      for (const j of this.joints) j.solve(dt);
      for (const c of this.contacts) this.solveContact(c);
    }
    for (let it = 0; it < this.iterations; it++) {
      for (const c of this.contacts) this.solvePosition(c);
    }

    // 4. Integrate positions
    for (const b of bodies) {
      if (b.type === 'static') continue;
      b.x += dt * (b.vx + b.pvx);
      b.y += dt * (b.vy + b.pvy);
      b.angle += dt * (b.w + b.pw);
      b.pvx = 0; b.pvy = 0; b.pw = 0;
      b.updateTransform();
    }
    this.time += dt;
  }

  collide(dt) {
    for (const b of this.bodies) b.contacts.length = 0;
    for (const s of this.sensors) s.touching.length = 0;
    const oldCache = this.cache;
    this.cache = new Map();
    this.contacts = [];

    const moving = this.bodies.filter(b => b.type !== 'static' && b.shapes.length);
    const test = (s1, s2) => {
      if (!shouldCollide(s1, s2)) return;
      if (s1.maxX < s2.minX || s1.minX > s2.maxX || s1.maxY < s2.minY || s1.minY > s2.maxY) return;
      const m = collideShapes(s1, s2);
      if (!m) return;
      if (s1.isSensor || s2.isSensor) {
        if (m.points.some(p => p.sep <= 0)) {
          if (s1.isSensor) s1.touching.push(s2);
          if (s2.isSensor) s2.touching.push(s1);
        }
        return;
      }
      this.addContact(m, oldCache);
    };

    for (const b of moving) {
      for (const s of b.shapes) {
        this.hash.query(s.minX - MARGIN, s.minY - MARGIN, s.maxX + MARGIN, s.maxY + MARGIN, t => test(s, t));
      }
    }
    for (let i = 0; i < moving.length; i++) {
      const A = moving[i];
      for (let j = i + 1; j < moving.length; j++) {
        const B = moving[j];
        if (A.type !== 'dynamic' && B.type !== 'dynamic') continue;
        for (const sa of A.shapes) for (const sb of B.shapes) test(sa, sb);
      }
    }
  }

  addContact(m, oldCache) {
    const a = m.a, b = m.b;
    const c = {
      shapeA: a, shapeB: b, bodyA: a.body, bodyB: b.body,
      nx: m.nx, ny: m.ny,
      friction: this.frictionMix(a.friction, b.friction),
      restitution: Math.max(a.restitution, b.restitution),
      points: m.points,
    };
    for (const p of c.points) {
      const key = a.id + ':' + b.id + ':' + p.id;
      const old = oldCache.get(key);
      p.normalImpulse = old ? old.normalImpulse : 0;
      p.tangentImpulse = old ? old.tangentImpulse : 0;
      p.pseudoImpulse = 0;
      this.cache.set(key, p);
    }
    this.contacts.push(c);
    c.bodyA.contacts.push(c);
    c.bodyB.contacts.push(c);
  }

  prepareContact(c, dt) {
    const A = c.bodyA, B = c.bodyB;
    const mA = A.invMass, mB = B.invMass, iA = A.invInertia, iB = B.invInertia;
    const nx = c.nx, ny = c.ny, tx = ny, ty = -nx;
    for (const p of c.points) {
      const rAx = p.x - A.x, rAy = p.y - A.y, rBx = p.x - B.x, rBy = p.y - B.y;
      p.rAx = rAx; p.rAy = rAy; p.rBx = rBx; p.rBy = rBy;
      const rnA = cross(rAx, rAy, nx, ny), rnB = cross(rBx, rBy, nx, ny);
      const kN = mA + mB + iA * rnA * rnA + iB * rnB * rnB;
      p.normalMass = kN > 0 ? 1 / kN : 0;
      const rtA = cross(rAx, rAy, tx, ty), rtB = cross(rBx, rBy, tx, ty);
      const kT = mA + mB + iA * rtA * rtA + iB * rtB * rtB;
      p.tangentMass = kT > 0 ? 1 / kT : 0;

      const dvx = B.vx - B.w * rBy - A.vx + A.w * rAy;
      const dvy = B.vy + B.w * rBx - A.vy - A.w * rAx;
      const vn = dvx * nx + dvy * ny;
      // Velocity target: bounce for fast impacts; for speculative contacts
      // (still apart) allow approaching exactly as far as the gap.
      if (vn < -BOUNCE_THRESHOLD && c.restitution > 0) p.target = -c.restitution * vn;
      else p.target = p.sep > 0 ? -p.sep / dt : 0;
      p.pseudoTarget = p.sep < -SLOP ? POSITION_BETA * (-p.sep - SLOP) / dt : 0;

      // Warm start
      const Px = p.normalImpulse * nx + p.tangentImpulse * tx;
      const Py = p.normalImpulse * ny + p.tangentImpulse * ty;
      A.vx -= mA * Px; A.vy -= mA * Py; A.w -= iA * cross(rAx, rAy, Px, Py);
      B.vx += mB * Px; B.vy += mB * Py; B.w += iB * cross(rBx, rBy, Px, Py);
    }
  }

  solveContact(c) {
    const A = c.bodyA, B = c.bodyB;
    const mA = A.invMass, mB = B.invMass, iA = A.invInertia, iB = B.invInertia;
    const nx = c.nx, ny = c.ny, tx = ny, ty = -nx;

    // Friction first, limited by the current normal impulse (Coulomb cone)
    for (const p of c.points) {
      const dvx = B.vx - B.w * p.rBy - A.vx + A.w * p.rAy;
      const dvy = B.vy + B.w * p.rBx - A.vy - A.w * p.rAx;
      const maxF = c.friction * p.normalImpulse;
      const old = p.tangentImpulse;
      p.tangentImpulse = Math.max(-maxF, Math.min(maxF, old - p.tangentMass * (dvx * tx + dvy * ty)));
      const l = p.tangentImpulse - old, Px = l * tx, Py = l * ty;
      A.vx -= mA * Px; A.vy -= mA * Py; A.w -= iA * cross(p.rAx, p.rAy, Px, Py);
      B.vx += mB * Px; B.vy += mB * Py; B.w += iB * cross(p.rBx, p.rBy, Px, Py);
    }
    // Normal (non-penetration, push only)
    for (const p of c.points) {
      const dvx = B.vx - B.w * p.rBy - A.vx + A.w * p.rAy;
      const dvy = B.vy + B.w * p.rBx - A.vy - A.w * p.rAx;
      const old = p.normalImpulse;
      p.normalImpulse = Math.max(0, old + p.normalMass * (p.target - (dvx * nx + dvy * ny)));
      const l = p.normalImpulse - old, Px = l * nx, Py = l * ny;
      A.vx -= mA * Px; A.vy -= mA * Py; A.w -= iA * cross(p.rAx, p.rAy, Px, Py);
      B.vx += mB * Px; B.vy += mB * Py; B.w += iB * cross(p.rBx, p.rBy, Px, Py);
    }
  }

  // Split impulse: pushes overlapping bodies apart through pseudo velocities
  // that move positions but are thrown away afterwards (no energy gain).
  solvePosition(c) {
    const A = c.bodyA, B = c.bodyB;
    const mA = A.invMass, mB = B.invMass, iA = A.invInertia, iB = B.invInertia;
    const nx = c.nx, ny = c.ny;
    for (const p of c.points) {
      if (p.pseudoTarget <= 0) continue;
      const dvx = B.pvx - B.pw * p.rBy - A.pvx + A.pw * p.rAy;
      const dvy = B.pvy + B.pw * p.rBx - A.pvy - A.pw * p.rAx;
      const old = p.pseudoImpulse;
      p.pseudoImpulse = Math.max(0, old + p.normalMass * (p.pseudoTarget - (dvx * nx + dvy * ny)));
      const l = p.pseudoImpulse - old, Px = l * nx, Py = l * ny;
      A.pvx -= mA * Px; A.pvy -= mA * Py; A.pw -= iA * cross(p.rAx, p.rAy, Px, Py);
      B.pvx += mB * Px; B.pvy += mB * Py; B.pw += iB * cross(p.rBx, p.rBy, Px, Py);
    }
  }

  // Total mechanical energy: kinetic + gravitational + spring (J).
  energy() {
    let e = 0;
    for (const b of this.bodies) {
      if (b.type !== 'dynamic') continue;
      e += b.kineticEnergy() - b.mass * b.gravityScale * (this.gx * b.x + this.gy * b.y);
    }
    for (const j of this.joints) e += j.springEnergy();
    return e;
  }
}
