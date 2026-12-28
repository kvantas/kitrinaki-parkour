// Upgrades (5 stats × 5 levels per car) and the 0..1 stat bars shown in the garage.
// Pure functions: a spec goes in, a new spec comes out.

import { Polygon } from '../physics/shapes.js';
import { LANDING } from './specs.js';

export const MAX_LEVEL = 5;
const BASE_PRICE = 40;   // coins for level 1 on the starter car
const GROWTH = 1.6;      // each level costs ×1.6 the one before

export const UPGRADES = [
  { id: 'engine', name: 'Μηχανή', desc: 'Περισσότερη δύναμη και ταχύτητα' },
  { id: 'grip', name: 'Λάστιχα', desc: 'Πιάνουν καλύτερα στις ανηφόρες' },
  { id: 'suspension', name: 'Ανάρτηση', desc: 'Αντέχει πιο σκληρές προσγειώσεις' },
  { id: 'air', name: 'Αέρας', desc: 'Γυρίζεις πιο γρήγορα στον αέρα' },
  { id: 'magnet', name: 'Μαγνήτης', desc: 'Μαζεύεις νομίσματα από πιο μακριά' },
];

const round5 = v => Math.max(5, Math.round(v / 5) * 5);

// Price of buying `level` (1..MAX_LEVEL). Dearer cars have dearer upgrades.
export function upgradePrice(car, level) {
  const tier = 1 + (car.price ?? 0) / 6000;
  return round5(BASE_PRICE * tier * GROWTH ** (level - 1));
}

// `levels` = { engine, grip, suspension, air, magnet } (missing = 0).
export function applyUpgrades(spec, levels = {}) {
  const L = id => Math.max(0, Math.min(MAX_LEVEL, levels[id] ?? 0));
  const e = L('engine'), g = L('grip'), s = L('suspension'), a = L('air'), m = L('magnet');
  return {
    ...spec,
    engine: { ...spec.engine, torque: spec.engine.torque * (1 + 0.1 * e), maxWheelSpeed: spec.engine.maxWheelSpeed * (1 + 0.06 * e) },
    grip: spec.grip + 0.06 * g,
    suspension: {
      ...spec.suspension,
      lower: spec.suspension.lower - 0.03 * s,
      upper: spec.suspension.upper + 0.01 * s,
      damping: spec.suspension.damping * (1 + 0.05 * s),
    },
    maxLanding: (spec.maxLanding ?? LANDING.base) + LANDING.perLevel * s,
    airControl: spec.airControl * (1 + 0.1 * a),
    maxAirSpin: spec.maxAirSpin + 0.25 * a,
    magnet: (spec.magnet ?? 1) + 0.4 * m,
  };
}

// One number for how good a car is: what it is worth new plus one point for each upgrade level that helps it
// drive (the magnet does not). Worlds ask for it (game/progress.js WORLD_POWER).
export const MAX_POWER_UPGRADES = 4 * MAX_LEVEL;
export const carPower = (car, levels = {}) => car.power + ['engine', 'grip', 'suspension', 'air'].reduce((n, k) => n + Math.min(MAX_LEVEL, levels[k] ?? 0), 0);

// Rotational inertia about the centre of mass: chassis (by area) + wheels as point masses.
export function carInertia(spec) {
  let area = 0, inertia = 0;
  for (const verts of spec.body) {
    const md = new Polygon(verts).massData();
    area += md.mass; inertia += md.inertia;
  }
  let I = inertia * spec.mass / area;
  for (const w of spec.wheels) I += w.mass * (w.x * w.x + w.y * w.y + 0.5 * w.radius * w.radius);
  return I;
}

export const totalMass = spec => spec.mass + spec.wheels.reduce((m, w) => m + w.mass, 0);

// Physical numbers behind the garage bars.
export function carNumbers(spec) {
  const r = spec.wheels[0].radius;
  const driven = spec.wheels.filter(w => w.drive).length;
  return {
    topSpeed: spec.engine.maxWheelSpeed * r,                               // m/s
    accel: (driven * spec.engine.torque / r) / totalMass(spec),            // m/s² at launch
    grip: spec.grip,
    suspension: spec.maxLanding ?? LANDING.base,                           // m/s of landing it survives
    air: spec.airControl / carInertia(spec),                               // rad/s² of air spin
  };
}

const RANGES = { topSpeed: [10, 34], accel: [2.5, 10], grip: [0.7, 1.7], suspension: [12, 29], air: [0.3, 3] };
export const STAT_NAMES = { topSpeed: 'Ταχύτητα', accel: 'Επιτάχυνση', grip: 'Κράτημα', suspension: 'Ανάρτηση', air: 'Αέρας' };

// 0..1 per stat, for bars.
export function carStats(spec) {
  const n = carNumbers(spec), out = {};
  for (const [k, [lo, hi]] of Object.entries(RANGES)) out[k] = Math.max(0, Math.min(1, (n[k] - lo) / (hi - lo)));
  return out;
}
