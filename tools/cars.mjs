// Measures how each car drives (headless). Usage: node tools/cars.mjs [carId] [--max] [--levels]
//   --max     with every upgrade at level 5
//   --levels  also lets the bot drive every level with each car
import { Run, STEP } from '../src/game/run.js';
import { CAR_LIST } from '../src/cars/specs.js';
import { applyUpgrades } from '../src/cars/upgrades.js';
import { botInput } from '../src/game/bot.js';
import { LEVEL_LIST } from '../src/levels/index.js';

export const FLAT = { id: 'flat', start: { x: 0, y: 0 }, killY: -20, pieces: [{ type: 'flat', len: 600 }] };
const MAXED = { engine: 5, grip: 5, suspension: 5, air: 5, magnet: 5 };

// Drives with fixed input until `until(run, t)` is true or `limit` s pass; returns elapsed time.
export function drive(run, input, until = () => false, limit = 30) {
  let t = 0;
  while (t < limit && !until(run, t)) {
    const i = typeof input === 'function' ? input(run, t) : input;
    run.setInput(i.gas, i.brake);
    run.fixedUpdate(STEP);
    t += STEP;
  }
  return t;
}

export function measure(spec) {
  const out = {};
  // Sag: settle at rest, compare chassis height with the spawn height.
  let run = new Run(FLAT, spec);
  const y0 = run.car.chassis.y;
  drive(run, { gas: false, brake: false }, () => false, 2);
  out.sag = y0 - run.car.chassis.y;

  // Launch: 0–50 km/h time, top speed, worst nose-up pitch.
  run = new Run(FLAT, spec);
  drive(run, { gas: false, brake: false }, () => false, 1);
  let pitch = 0;
  out.t50 = drive(run, { gas: true, brake: false }, r => { pitch = Math.max(pitch, r.car.chassis.angle); return r.car.forwardSpeed >= 50 / 3.6; }, 20);
  drive(run, { gas: true, brake: false }, r => { pitch = Math.max(pitch, r.car.chassis.angle); return r.car.chassis.x > 500; }, 40);
  out.top = run.car.forwardSpeed * 3.6;
  out.pitch = pitch * 180 / Math.PI;

  // Braking from top speed to standstill: distance.
  const x0 = run.car.chassis.x;
  drive(run, { gas: false, brake: true }, r => r.car.forwardSpeed < 0.5, 20);
  out.brake = run.car.chassis.x - x0;

  // Drops: from h metres onto flat ground, level and 25° nose-down, no input.
  for (const [h, a] of [[3, 0], [5, 0], [3, -0.44]]) {
    run = new Run(FLAT, spec);
    for (const b of run.car.bodies) { b.y += h; }
    rotate(run, a);
    drive(run, { gas: false, brake: false }, () => false, 3);
    out[`drop${h}${a ? 'tilt' : ''}`] = run.state === 'playing' ? 'ok' : 'BOOM';
  }

  // Air spin: time for a full backflip high in the air holding gas.
  run = new Run(FLAT, spec);
  for (const b of run.car.bodies) { b.y += 200; }
  const a0 = run.car.chassis.angle;
  out.flip = drive(run, { gas: true, brake: false }, r => r.car.chassis.angle - a0 >= 2 * Math.PI, 6);
  return out;
}

function rotate(run, a) {
  const c = run.car.chassis, cos = Math.cos(a), sin = Math.sin(a);
  for (const b of run.car.bodies) {
    const dx = b.x - c.x, dy = b.y - c.y;
    b.x = c.x + cos * dx - sin * dy; b.y = c.y + sin * dx + cos * dy; b.angle += a;
    b.updateTransform?.();
  }
}

export function playLevel(level, spec) {
  const run = new Run(level, spec);
  drive(run, r => botInput(r), r => r.state !== 'playing', level.targetTime * 3);
  return run;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const only = process.argv[2]?.startsWith('-') ? null : process.argv[2];
  const max = process.argv.includes('--max');
  for (const car of CAR_LIST) {
    if (only && car.id !== only) continue;
    const spec = max ? applyUpgrades(car, MAXED) : car;
    const m = measure(spec);
    console.log(`${car.id.padEnd(12)} sag ${(m.sag * 100).toFixed(1)}cm  0-50 ${m.t50.toFixed(2)}s  top ${m.top.toFixed(0)}km/h  pitch ${m.pitch.toFixed(0)}°  brake ${m.brake.toFixed(1)}m  drop3 ${m.drop3} drop5 ${m.drop5} drop3tilt ${m.drop3tilt}  flip ${m.flip.toFixed(2)}s`);
    if (process.argv.includes('--levels')) {
      console.log('   ' + LEVEL_LIST.map(l => {
        const r = playLevel(l, spec);
        return `${l.id} ${r.state === 'finished' ? r.time.toFixed(1) + 's' : r.state + '@' + r.car.chassis.x.toFixed(0)}`;
      }).join('  '));
    }
  }
}
