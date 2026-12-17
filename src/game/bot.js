// A simple automatic driver, used by tests to prove a track can be finished.
// On the ground: full gas unless the car is doing a big wheelie (measured
// against the surface the wheels actually touch, so loops work too), and no
// faster than the speed the levels are built for (faster cars could go
// quicker, but a careful player wouldn't on bumps and steps).
// In the air: gas/brake (with a little damping) to match the slope it will land on.

import { groundAt } from './terrain.js';

export const CRUISE = 18.5; // m/s ≈ 67 km/h, the starter car's top speed is 18 m/s

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Surface angle under the wheels from their contact normals (segment → wheel).
function surfaceAngle(car) {
  let nx = 0, ny = 0;
  for (const w of car.wheels) {
    for (const k of w.body.contacts) {
      const s = k.shapeA.type === 'segment' ? 1 : -1;
      nx += s * k.nx; ny += s * k.ny;
    }
  }
  return nx || ny ? Math.atan2(ny, nx) - Math.PI / 2 : null;
}

export function botInput(run) {
  const car = run.car, c = car.chassis;
  if (!car.airborne) {
    const angle = surfaceAngle(car) ?? groundAt(run.terrain, c.x).angle;
    return { gas: wrap(c.angle - angle) < 0.5 && car.forwardSpeed < CRUISE, brake: false };
  }
  const g = groundAt(run.terrain, c.x + c.vx * 0.4);
  const target = Number.isFinite(g.y) ? g.angle : 0;
  const err = wrap(c.angle - target) + 0.25 * c.w;
  if (err > 0.08) return { gas: false, brake: true };
  if (err < -0.08) return { gas: true, brake: false };
  return { gas: false, brake: false };
}
