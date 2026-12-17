// Velocity-level joints (sequential impulses).
// Small position errors are fixed with Baumgarte stabilisation (BETA).

const BETA = 0.2;

const cross = (ax, ay, bx, by) => ax * by - ay * bx;

function applyImpulse(A, B, px, py, la, lb) {
  A.vx -= A.invMass * px; A.vy -= A.invMass * py; A.w -= A.invInertia * la;
  B.vx += B.invMass * px; B.vy += B.invMass * py; B.w += B.invInertia * lb;
}

// Wheel joint = car suspension. The wheel centre (anchorB on body B) slides
// along an axis fixed in body A, held by a spring-damper (stiffness k in N/m,
// damping c in N·s/m) and translation limits. The wheel spins freely; an
// optional motor drives the RELATIVE angular velocity wB − wA towards
// motorSpeed with at most maxMotorTorque, so every motor torque on the wheel
// produces the opposite reaction torque on the chassis.
export class WheelJoint {
  constructor(def) {
    this.bodyA = def.bodyA; this.bodyB = def.bodyB;
    this.lax = def.anchorA.x; this.lay = def.anchorA.y;
    this.lbx = def.anchorB?.x ?? 0; this.lby = def.anchorB?.y ?? 0;
    const al = Math.hypot(def.axis.x, def.axis.y);
    this.axisX = def.axis.x / al; this.axisY = def.axis.y / al;
    this.stiffness = def.stiffness ?? 0;
    this.damping = def.damping ?? 0;
    this.lower = def.lower ?? -Infinity;
    this.upper = def.upper ?? Infinity;
    this.motorSpeed = def.motorSpeed ?? 0;
    this.maxMotorTorque = def.maxMotorTorque ?? 0;
    this.impulse = 0; this.springImpulse = 0; this.motorImpulse = 0;
    this.lowerImpulse = 0; this.upperImpulse = 0;
    this.translation = 0;
  }

  prepare(dt) {
    const A = this.bodyA, B = this.bodyB;
    const mA = A.invMass, mB = B.invMass, iA = A.invInertia, iB = B.invInertia;
    const rAx = A.cos * this.lax - A.sin * this.lay, rAy = A.sin * this.lax + A.cos * this.lay;
    const rBx = B.cos * this.lbx - B.sin * this.lby, rBy = B.sin * this.lbx + B.cos * this.lby;
    const dx = B.x + rBx - A.x - rAx, dy = B.y + rBy - A.y - rAy;
    const axx = A.cos * this.axisX - A.sin * this.axisY, axy = A.sin * this.axisX + A.cos * this.axisY;
    const ayx = -axy, ayy = axx;
    this.axx = axx; this.axy = axy; this.ayx = ayx; this.ayy = ayy;

    // Point-on-line constraint (perpendicular to the axis)
    this.sAy = cross(dx + rAx, dy + rAy, ayx, ayy);
    this.sBy = cross(rBx, rBy, ayx, ayy);
    const kY = mA + mB + iA * this.sAy * this.sAy + iB * this.sBy * this.sBy;
    this.massY = kY > 0 ? 1 / kY : 0;
    this.errY = dx * ayx + dy * ayy;

    // Axial: spring + limits
    this.sAx = cross(dx + rAx, dy + rAy, axx, axy);
    this.sBx = cross(rBx, rBy, axx, axy);
    const invAx = mA + mB + iA * this.sAx * this.sAx + iB * this.sBx * this.sBx;
    this.axialMass = invAx > 0 ? 1 / invAx : 0;
    this.translation = dx * axx + dy * axy;

    if (this.stiffness > 0) {
      // Implicit (soft) spring: unconditionally stable for any k and c.
      this.gamma = 1 / (dt * (this.damping + dt * this.stiffness));
      this.springBias = this.translation * dt * this.stiffness * this.gamma;
      this.springMass = 1 / (invAx + this.gamma);
    } else {
      this.gamma = 0; this.springBias = 0; this.springMass = 0; this.springImpulse = 0;
    }
    if (this.lower === -Infinity) this.lowerImpulse = 0;
    if (this.upper === Infinity) this.upperImpulse = 0;

    this.motorMass = iA + iB > 0 ? 1 / (iA + iB) : 0;

    // Warm start
    const axial = this.springImpulse + this.lowerImpulse - this.upperImpulse;
    const px = this.impulse * ayx + axial * axx, py = this.impulse * ayy + axial * axy;
    applyImpulse(A, B, px, py,
      this.impulse * this.sAy + axial * this.sAx + this.motorImpulse,
      this.impulse * this.sBy + axial * this.sBx + this.motorImpulse);
  }

  axialVelocity(A, B) {
    return this.axx * (B.vx - A.vx) + this.axy * (B.vy - A.vy) + this.sBx * B.w - this.sAx * A.w;
  }

  solve(dt) {
    const A = this.bodyA, B = this.bodyB;

    if (this.stiffness > 0) {
      const cdot = this.axialVelocity(A, B);
      const imp = -this.springMass * (cdot + this.springBias + this.gamma * this.springImpulse);
      this.springImpulse += imp;
      applyImpulse(A, B, imp * this.axx, imp * this.axy, imp * this.sAx, imp * this.sBx);
    }

    if (this.maxMotorTorque > 0) {
      const cdot = B.w - A.w - this.motorSpeed;
      const old = this.motorImpulse, max = this.maxMotorTorque * dt;
      this.motorImpulse = Math.max(-max, Math.min(max, old - this.motorMass * cdot));
      const imp = this.motorImpulse - old;
      A.w -= A.invInertia * imp;
      B.w += B.invInertia * imp;
    } else {
      this.motorImpulse = 0;
    }

    if (this.lower !== -Infinity) {
      const C = this.translation - this.lower;
      const bias = C > 0 ? C / dt : BETA * C / dt;
      const old = this.lowerImpulse;
      this.lowerImpulse = Math.max(0, old - this.axialMass * (this.axialVelocity(A, B) + bias));
      const imp = this.lowerImpulse - old;
      applyImpulse(A, B, imp * this.axx, imp * this.axy, imp * this.sAx, imp * this.sBx);
    }
    if (this.upper !== Infinity) {
      const C = this.upper - this.translation;
      const bias = C > 0 ? C / dt : BETA * C / dt;
      const old = this.upperImpulse;
      this.upperImpulse = Math.max(0, old - this.axialMass * (-this.axialVelocity(A, B) + bias));
      const imp = -(this.upperImpulse - old);
      applyImpulse(A, B, imp * this.axx, imp * this.axy, imp * this.sAx, imp * this.sBx);
    }

    const cdot = this.ayx * (B.vx - A.vx) + this.ayy * (B.vy - A.vy) + this.sBy * B.w - this.sAy * A.w;
    const imp = -this.massY * (cdot + BETA * this.errY / dt);
    this.impulse += imp;
    applyImpulse(A, B, imp * this.ayx, imp * this.ayy, imp * this.sAy, imp * this.sBy);
  }

  // Elastic energy stored in the spring (J).
  springEnergy() { return 0.5 * this.stiffness * this.translation * this.translation; }
}

// Revolute joint (hinge): keeps anchorA on body A and anchorB on body B together.
export class RevoluteJoint {
  constructor(def) {
    this.bodyA = def.bodyA; this.bodyB = def.bodyB;
    this.lax = def.anchorA.x; this.lay = def.anchorA.y;
    this.lbx = def.anchorB.x; this.lby = def.anchorB.y;
    this.ix = 0; this.iy = 0;
  }

  prepare(dt) {
    const A = this.bodyA, B = this.bodyB;
    const mA = A.invMass, mB = B.invMass, iA = A.invInertia, iB = B.invInertia;
    const rAx = A.cos * this.lax - A.sin * this.lay, rAy = A.sin * this.lax + A.cos * this.lay;
    const rBx = B.cos * this.lbx - B.sin * this.lby, rBy = B.sin * this.lbx + B.cos * this.lby;
    this.rAx = rAx; this.rAy = rAy; this.rBx = rBx; this.rBy = rBy;
    const k11 = mA + mB + iA * rAy * rAy + iB * rBy * rBy;
    const k12 = -iA * rAx * rAy - iB * rBx * rBy;
    const k22 = mA + mB + iA * rAx * rAx + iB * rBx * rBx;
    let det = k11 * k22 - k12 * k12;
    det = det !== 0 ? 1 / det : 0;
    this.m11 = det * k22; this.m12 = -det * k12; this.m22 = det * k11;
    this.biasX = -BETA / dt * (B.x + rBx - A.x - rAx);
    this.biasY = -BETA / dt * (B.y + rBy - A.y - rAy);
    applyImpulse(A, B, this.ix, this.iy, cross(rAx, rAy, this.ix, this.iy), cross(rBx, rBy, this.ix, this.iy));
  }

  solve() {
    const A = this.bodyA, B = this.bodyB;
    const cx = B.vx - B.w * this.rBy - A.vx + A.w * this.rAy;
    const cy = B.vy + B.w * this.rBx - A.vy - A.w * this.rAx;
    const bx = this.biasX - cx, by = this.biasY - cy;
    const px = this.m11 * bx + this.m12 * by, py = this.m12 * bx + this.m22 * by;
    this.ix += px; this.iy += py;
    applyImpulse(A, B, px, py, cross(this.rAx, this.rAy, px, py), cross(this.rBx, this.rBy, px, py));
  }

  springEnergy() { return 0; }
}
