// Follows a body smoothly and looks ahead in the direction of travel.
export class Camera {
  constructor(x = 0, y = 0) {
    this.x = x; this.y = y;
    this.lead = 0;
    this.minY = -Infinity;
  }

  snapTo(body) {
    this.x = body.x; this.y = body.y + 1.5; this.lead = 0;
  }

  update(dt, body) {
    const ease = k => 1 - Math.exp(-k * dt);
    const targetLead = Math.max(-4, Math.min(7, body.vx * 0.45));
    this.lead += (targetLead - this.lead) * ease(2);
    this.x += (body.x + this.lead - this.x) * ease(6);
    const ty = Math.max(this.minY, body.y + 1.5);
    this.y += (ty - this.y) * ease(4);
  }
}
