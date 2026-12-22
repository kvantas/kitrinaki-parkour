// Follows a body smoothly and looks ahead in the direction of travel.
// Inside a 360° loop the view is held at the loop centre instead, so the
// ground stays on screen at the top and the look-ahead does not flip with vx. A loop taller than
// the screen cannot be held still: there the view moves with the car, as far as it has to.

const LOOP_MARGIN = 2; // m before/after the loop where the hold starts/ends
const REACH = 3.8;     // m the car may be above or below the held view before the view follows
const EASE = { y: 4, loop: 10 };   // how fast the height follows (per s): in the open, in a loop

// The loop whose x-range (plus margin) contains x, or null.
export function loopAt(loops, x) {
  return loops?.find(l => Math.abs(x - l.x) < l.r + LOOP_MARGIN) ?? null;
}

export class Camera {
  constructor(x = 0, y = 0) {
    this.x = x; this.y = y;
    this.lead = 0;
    this.minY = -Infinity;
    this.hold = 0;     // 0..1, how much the loop centre replaces the chassis as target
    this.loop = null;  // loop being held (kept while easing out)
  }

  snapTo(body) {
    this.x = body.x; this.y = body.y + 1.5; this.lead = 0; this.hold = 0; this.loop = null;
  }

  update(dt, body, loops) {
    const ease = k => 1 - Math.exp(-k * dt);
    const inside = loopAt(loops, body.x);
    if (inside) this.loop = inside;
    this.hold += ((inside ? 1 : 0) - this.hold) * ease(5);
    if (!inside && this.hold < 0.01) { this.hold = 0; this.loop = null; }

    const targetLead = Math.max(-4, Math.min(7, body.vx * 0.45)) * (1 - this.hold);
    this.lead += (targetLead - this.lead) * ease(2);
    this.x += (body.x + this.lead - this.x) * ease(6);
    const follow = body.y + 1.5;
    let target = follow;
    if (this.loop) {
      const off = body.y - this.loop.y, held = this.loop.y + off - Math.max(-REACH, Math.min(REACH, off));
      target += (held - follow) * this.hold;
    }
    this.y += (Math.max(this.minY, target) - this.y) * ease(EASE.y + (EASE.loop - EASE.y) * this.hold);
  }
}
