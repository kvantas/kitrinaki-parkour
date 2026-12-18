// A simple automatic driver, used by tests to prove a track can be finished.
// On the ground: full gas unless the car is doing a big wheelie (measured
// against the surface the wheels actually touch, so loops work too), and no
// faster than the speed the levels are built for (faster cars could go
// quicker, but a careful player wouldn't on bumps and steps).
// It stops at the edge before a lift and waits for it (liftInput).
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

// Like a careful player at a lift (a platform moving up and down across a pit):
// slow down, stop with the bumper just short of the edge, and go once the lift is
// level with the ground. Horizontal ferries are always level, so the bot just
// drives on. Returns { gas, brake } while a lift is ahead, else null.
const CRAWL = 4; // m/s

// Speed that lets the car stop with its bumper `gap` metres further on.
const approach = (car, gap, brakeAcc, go) => {
  if (gap < 0.3) return go ? { gas: true, brake: false } : { gas: false, brake: true };
  const v = car.forwardSpeed, target = Math.min(CRAWL, Math.sqrt(2 * brakeAcc * gap));
  return { gas: v < target, brake: v > target + 0.3 };
};

function liftInput(run) {
  if (!run.objects.some(o => o.def.type === 'platform')) return null; // scanning ahead is slow
  const car = run.car, c = car.chassis, v = car.forwardSpeed;
  const g = -run.world.gy, brakeAcc = 0.3 * g;
  const reach = 4 + v * v / (2 * brakeAcc);
  const nose = Math.max(...car.spec.body.flat().map(p => p.x));
  const ride = car.wheels.flatMap(w => w.body.contacts).map(k => [k.bodyA, k.bodyB].find(b => b.userData?.kind === 'platform')).find(Boolean);
  if (ride) {
    // On a lift: wait short of a higher ledge until the lift is up level with it.
    const lift = run.objects.find(o => o.body === ride);
    if (!lift?.def.dy) return null;
    for (let d = 0.25; d < reach; d += 0.25) {
      const ledge = groundAt(run.terrain, c.x + d).y;
      if (ledge === -Infinity) continue;
      if (ledge < ride.y + 0.2 + 0.2) return null;
      return approach(car, d - nose - 0.4, brakeAcc, false);
    }
    return null;
  }
  let wasGround = true;
  for (let d = 0.25; d < reach; d += 0.25) {
    const ground = groundAt(run.terrain, c.x + d).y > -Infinity;
    if (wasGround && !ground) {
      const edgeX = c.x + d, edgeY = groundAt(run.terrain, edgeX - 0.5).y;
      const lift = run.objects.find(o => o.def.type === 'platform' && o.def.dy &&
        o.body.x - o.def.w / 2 < edgeX + 1.5 && o.body.x + o.def.w / 2 > edgeX + 1.5);
      if (!lift) return null;
      return approach(car, d - nose - 0.4, brakeAcc, Math.abs(lift.body.y + 0.2 - edgeY) < 0.2);
    }
    wasGround = ground;
  }
  return null;
}

export function botInput(run) {
  const car = run.car, c = car.chassis;
  if (!car.airborne) {
    const lift = liftInput(run);
    if (lift) return lift;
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
