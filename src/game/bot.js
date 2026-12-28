// A simple automatic driver, used by tests to prove a track can be finished.
// On the ground: full gas unless the car is doing a big wheelie (measured
// against the surface the wheels actually touch, so loops work too), and no
// faster than the speed the levels are built for (faster cars could go
// quicker, but a careful player wouldn't on bumps and steps).
// It stops at the edge before a lift or a drawbridge and waits for it, and crosses
// launch buttons slowly so they throw it up onto the ledge beyond (liftInput). It parks on the plate of a hold
// bridge until the deck is down, and crosses rope bridges at ROPE_SPEED.
// Inside an upgrade gate's zone, before and on a crumbling bridge, and on tracks marked `flatOut` it drives
// flat out.
// In the air: gas/brake (with a little damping) to match the slope it will land on.

import { groundAt } from './terrain.js';

export const CRUISE = 18.5; // m/s ≈ 67 km/h, the starter car's top speed is 18 m/s

const ROPE_SPEED = 5.5; // m/s over a rope bridge: slow enough to stay on the deck
const BRIDGE_RUN = 45; // m before a crumbling bridge where it starts to hurry

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Surface angle under the wheels from their contact normals (contact normals point from body A
// to body B, so the sign depends on which side the wheel is: terrain, lifts and plates differ).
function surfaceAngle(car) {
  let nx = 0, ny = 0;
  for (const w of car.wheels) {
    for (const k of w.body.contacts) {
      const s = k.bodyB === w.body ? 1 : -1;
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
const PISTON_SPEED = 4; // m/s across a launch button: forward drift that carries it onto the ledge

const hold = (car, v) => ({ gas: car.forwardSpeed < v, brake: car.forwardSpeed > v + 0.4 });

// Speed that lets the car stop with its bumper `gap` metres further on.
const approach = (car, gap, brakeAcc, go) => {
  if (gap < 0.3) return go ? { gas: true, brake: false } : { gas: false, brake: true };
  const v = car.forwardSpeed, target = Math.min(CRAWL, Math.sqrt(2 * brakeAcc * gap));
  return { gas: v < target, brake: v > target + 0.3 };
};

const WAITS = new Set(['elevator', 'piston', 'drawbridge', 'hold', 'rope']);

function liftInput(run) {
  if (!run.objects.some(o => o.vertical || WAITS.has(o.def.type))) return null; // scanning ahead is slow
  const car = run.car, c = car.chassis, v = car.forwardSpeed;
  const g = -run.world.gy, brakeAcc = 0.3 * g;
  const reach = 4 + v * v / (2 * brakeAcc);
  const plate = run.objects.find(o => o.def.type === 'hold' && !o.ready && c.x < o.d.button + 1 && c.x > o.d.button - reach);
  if (plate) return approach(car, plate.d.button - c.x, brakeAcc, false);
  const rope = run.objects.find(o => o.def.type === 'rope' && c.x > o.def.x - 12 - reach && c.x < o.def.x + o.def.len + 1);
  if (rope && !run.objects.some(o => o.def.type === 'gate' && o.inside(c.x))) return hold(car, Math.sqrt(ROPE_SPEED ** 2 + 2 * brakeAcc * Math.max(0, rope.def.x - 12 - c.x)));
  const nose = Math.max(...car.spec.body.flat().map(p => p.x));
  const ride = car.wheels.flatMap(w => w.body.contacts).map(k => [k.bodyA, k.bodyB].find(b => b.type === 'kinematic')).find(Boolean);
  const lift = ride && run.objects.find(o => o.body === ride);
  if (ride && !(lift?.def.type === 'drawbridge' && !lift.ready)) {   // (a drawbridge that is in lies in the road)
    // On a lift: wait short of a higher ledge until the lift is up level with it.
    if (lift?.def.type === 'piston') return hold(car, PISTON_SPEED);
    if (!lift?.vertical) return null;
    // Compare with the ground just past the lift's far edge only (a climb may start there).
    const edge = lift.body.x + lift.d.w / 2, ledge = groundAt(run.terrain, edge + 0.05).y;
    if (!(ledge > ride.y + 0.2 + 0.2)) return null;
    return approach(car, edge - c.x - nose - 0.4, brakeAcc, false);
  }
  let wasGround = true;
  for (let d = 0.25; d < reach; d += 0.25) {
    const ground = groundAt(run.terrain, c.x + d).y > -Infinity;
    if (wasGround && !ground) {
      const edgeX = c.x + d, edgeY = groundAt(run.terrain, edgeX - 0.5).y;
      const at = type => run.objects.find(o => o.def.type === type && Math.abs(o.def.x - edgeX) < 1);
      // Launch button: arrive at PISTON_SPEED, braking no harder than brakeAcc.
      if (at('piston')) return hold(car, Math.sqrt(PISTON_SPEED ** 2 + 2 * brakeAcc * Math.max(0, d - nose - 0.4)));
      const bridge = at('drawbridge');
      if (bridge) return bridge.ready ? null : approach(car, d - nose - 0.4, brakeAcc, false);
      const lift = run.objects.find(o => o.vertical &&
        o.body.x - o.d.w / 2 < edgeX + 1.5 && o.body.x + o.d.w / 2 > edgeX + 1.5);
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
    const hurry = o => (o.def.type === 'gate' && o.inside(c.x)) || (o.def.type === 'bridge' && c.x > o.def.x - BRIDGE_RUN && c.x < o.def.x + o.def.len);
    const cap = run.trackDef.flatOut || run.objects.some(hurry) ? Infinity : CRUISE;
    return { gas: wrap(c.angle - angle) < 0.5 && car.forwardSpeed < cap, brake: false };
  }
  const g = groundAt(run.terrain, c.x + c.vx * 0.4);
  const target = Number.isFinite(g.y) ? g.angle : 0;
  const err = wrap(c.angle - target) + 0.25 * c.w;
  if (err > 0.08) return { gas: false, brake: true };
  if (err < -0.08) return { gas: true, brake: false };
  return { gas: false, brake: false };
}
