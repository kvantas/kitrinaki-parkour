// Trauma-based screen shake: offset magnitude = trauma², trauma decays linearly.
// Pure (the noise is a deterministic function of time), so it can be tested.

const MAX_PX = 6;      // largest offset in canvas pixels at trauma 1
const DECAY = 1.4;     // trauma lost per second

export class Shake {
  constructor() { this.trauma = 0; this.t = 0; }

  add(amount) { this.trauma = Math.min(1, this.trauma + amount); }

  update(dt) {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - DECAY * dt);
  }

  // Integer pixel offset { x, y } for this frame.
  offset() {
    const m = this.trauma * this.trauma * MAX_PX;
    if (m < 0.5) return { x: 0, y: 0 };
    const t = this.t * 60;
    return { x: Math.round(Math.sin(t * 1.7) * m), y: Math.round(Math.sin(t * 2.3 + 1) * m) };
  }
}
