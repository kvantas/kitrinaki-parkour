// A simple automatic driver, used by tests to prove a track can be finished.
// On the ground: full gas unless the car is doing a big wheelie.
// In the air: gas/brake (with a little damping) to match the slope it will land on.

import { groundAt } from './terrain.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function botInput(run) {
  const car = run.car, c = car.chassis;
  if (!car.airborne) {
    const g = groundAt(run.terrain, c.x);
    return { gas: wrap(c.angle - g.angle) < 0.5, brake: false };
  }
  const g = groundAt(run.terrain, c.x + c.vx * 0.4);
  const target = Number.isFinite(g.y) ? g.angle : 0;
  const err = wrap(c.angle - target) + 0.25 * c.w;
  if (err > 0.08) return { gas: false, brake: true };
  if (err < -0.08) return { gas: true, brake: false };
  return { gas: false, brake: false };
}
