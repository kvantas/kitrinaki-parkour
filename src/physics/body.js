// Rigid body. The body origin IS its centre of mass; place shapes around it.

let nextBodyId = 1;

export class Body {
  constructor(def = {}) {
    this.id = nextBodyId++;
    this.type = def.type ?? 'dynamic'; // 'dynamic' | 'static' | 'kinematic'
    this.x = def.x ?? 0;
    this.y = def.y ?? 0;
    this.angle = def.angle ?? 0;
    this.vx = def.vx ?? 0;
    this.vy = def.vy ?? 0;
    this.w = def.w ?? 0; // angular velocity, rad/s, counter-clockwise positive
    this.pvx = 0; this.pvy = 0; this.pw = 0; // pseudo velocities (position correction only)
    this.fx = 0; this.fy = 0; this.torque = 0;
    this.gravityScale = def.gravityScale ?? 1;
    this.linearDamping = def.linearDamping ?? 0;
    this.angularDamping = def.angularDamping ?? 0;
    this.mass = 0; this.invMass = 0;
    this.inertia = 0; this.invInertia = 0;
    this.shapes = [];
    this.contacts = []; // contacts touching this body during the last step
    this.userData = def.userData ?? null;
    this.cos = Math.cos(this.angle);
    this.sin = Math.sin(this.angle);
  }

  setMass(mass, inertia) {
    if (this.type !== 'dynamic') return;
    this.mass = mass;
    this.invMass = mass > 0 ? 1 / mass : 0;
    this.inertia = inertia;
    this.invInertia = inertia > 0 ? 1 / inertia : 0;
  }

  // Sum the mass of all non-sensor shapes (shape.density in kg/m²).
  setMassFromShapes() {
    let m = 0, I = 0;
    for (const s of this.shapes) {
      if (s.isSensor) continue;
      const d = s.massData();
      m += d.mass; I += d.inertia;
    }
    this.setMass(m, I);
  }

  updateTransform() {
    this.cos = Math.cos(this.angle);
    this.sin = Math.sin(this.angle);
    for (const s of this.shapes) s.update(this);
  }

  toWorld(lx, ly) {
    return { x: this.x + this.cos * lx - this.sin * ly, y: this.y + this.sin * lx + this.cos * ly };
  }

  velocityAt(px, py) {
    return { x: this.vx - this.w * (py - this.y), y: this.vy + this.w * (px - this.x) };
  }

  applyForce(fx, fy, px = this.x, py = this.y) {
    this.fx += fx; this.fy += fy;
    this.torque += (px - this.x) * fy - (py - this.y) * fx;
  }

  applyTorque(t) { this.torque += t; }

  applyImpulse(ix, iy, px = this.x, py = this.y) {
    this.vx += ix * this.invMass;
    this.vy += iy * this.invMass;
    this.w += this.invInertia * ((px - this.x) * iy - (py - this.y) * ix);
  }

  kineticEnergy() {
    return 0.5 * this.mass * (this.vx * this.vx + this.vy * this.vy) + 0.5 * this.inertia * this.w * this.w;
  }
}
