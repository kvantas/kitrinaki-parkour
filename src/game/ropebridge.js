// Rope bridge: loose timbers hanging from ropes across a pit.
//
// The deck is a chain of knots with a timber between every two. Each knot is pulled back by its
// neighbours and by its rest place on a sagging curve. The car's wheels push down the two knots of
// the timber they stand on, more the nearer one, so timbers tip and sink; the push runs along the
// bridge as a wave and comes back from the ends. The timbers are kinematic bodies that follow this
// simulation, so it stays stable whatever the car weighs, and it is the same on every run (ghosts
// and the daily track need that). As neighbours share a knot there are never steps between timbers.
//
// The deck hangs in a deep curve, so a car that comes in fast flies off the ramp and drops onto it. The ropes
// hold a landing of `strength` m/s (times how much harder than the Κιτρινάκι the car lands: suspension helps);
// a harder one snaps them and the timbers fall, and so does racing over it at more than RACE times that. So: slow
// down before the bridge.

import { Polygon } from '../physics/shapes.js';
import { GROUND, CAR } from './layers.js';
import { groundAt } from './terrain.js';
import { surfaceOpts } from './surfaces.js';
import { LANDING } from '../cars/specs.js';

const THICK = 0.24;          // m
const TIMBER = 1.05;         // m from knot to knot
const SAG = 0.12;            // rest sag as a share of the length
export const STRENGTH = 7.5; // m/s of landing the ropes hold with a new Κιτρινάκι
export const RACE = 1.9;
// Per unit of timber mass: neighbour pull, pull to the rest place, damping (whole bridge / between
// neighbours). push: m/s² the full weight of a 340 kg car gives a knot (√ of the mass for others)
// yield: s the ropes take to feel a load; without it heavy wheels and deck rock each other for ever
export const ROPE = { pull: 700, rest: 5, damp: 0.4, smooth: 3, push: 80, yield: 0.015 };
// Limits: push in car weights, knot speed (m/s), way from rest (m). Next to the ground the ropes hold tight
// (`end` m more for every knot away from it), or a fast car would run into a steep last timber.
export const MAX = { share: 3, speed: 5, down: 1.5, up: 0.8, end: 0.1 };
// uneven: m the knots lie off the smooth curve · tip: how much a timber tips about its middle under a
// wheel (its far end lifts) · wind: m/s², a slow breeze that never lets it hang still
export const LOOSE = { uneven: 0.04, tip: 1, wind: 0.7 };
// The deck writhes: a wave of `high` m runs along it, `turn` rad per knot (about three wheelbases long, so
// it lifts the nose and the tail of a car in turn) and `speed` rad/s (negative: towards the car). It
// dies out over `ends` knots at both ends.
export const SWAY = { high: 0.45, turn: 0.95, speed: -3, ends: 7 };
// The ropes at the sides hold a car that tips over: beyond `free` rad from the slope of the deck they turn
// it back (rad/s² per rad, damping per s), and they never let it spin faster than `spin` rad/s, or it would
// leave the bridge tumbling. Only while it touches the bridge, so flips in the air stay free.
export const RAIL = { free: 0.8, pull: 50, damp: 7, spin: 4, past: 7 };   // past: m beyond the ends (the ramps)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class RopeBridge {
  constructor(world, terrain, d) {
    const n = Math.max(6, Math.round(d.len / TIMBER)), sag = d.sag ?? d.len * SAG;
    const left = groundAt(terrain, d.x - 0.05).y, right = groundAt(terrain, d.x + d.len + 0.05).y;
    this.x = d.x;
    this.pitch = d.len / n;
    this.strength = d.strength ?? STRENGTH;
    this.broken = false;
    this.last = -1;                          // last timber a wheel came onto (for the creaks)
    // n + 1 knots; q = way from rest, v = its speed. The first and the last are tied to the ground.
    this.knots = Array.from({ length: n + 1 }, (_, j) => {
      const s = j / n, inner = j > 0 && j < n ? 1 : 0;
      return { rest: left + (right - left) * s - 4 * sag * s * (1 - s) + inner * LOOSE.uneven * Math.sin(j * 2.4), q: 0, v: 0, push: 0, load: 0, sway: 0 };
    });
    this.timbers = Array.from({ length: n }, (_, i) => {
      const at = this.place(i);
      const body = world.createBody({ type: 'kinematic', ...at, userData: { kind: 'timber', w: this.pitch, thick: THICK } });
      world.addShape(body, Polygon.box(this.pitch / 2 + 0.01, THICK / 2, { ...surfaceOpts('wood'), category: GROUND, mask: GROUND | CAR }));
      body.updateTransform();
      return body;
    });
  }

  height(j) { const k = this.knots[j]; return k.rest + k.q + k.sway; }

  // Where timber i lies: its top edge joins knots i and i + 1.
  place(i) {
    const a = this.height(i), b = this.height(i + 1), angle = Math.atan2(b - a, this.pitch);
    return { x: this.x + this.pitch * (i + 0.5) + Math.sin(angle) * THICK / 2, y: (a + b) / 2 - Math.cos(angle) * THICK / 2, angle };
  }

  holdCar(car) {
    const c = car.chassis, n = this.timbers.length, i = (c.x - this.x) / this.pitch;
    if (car.state !== 'driving' || car.airborne || i < -RAIL.past / this.pitch || i > n + RAIL.past / this.pitch) return;
    const deck = this.timbers[clamp(Math.floor(i), 0, n - 1)].angle, tilt = Math.atan2(Math.sin(c.angle - deck), Math.cos(c.angle - deck));
    const over = Math.sign(tilt) * Math.max(0, Math.abs(tilt) - RAIL.free);
    c.w = clamp(c.w, -RAIL.spin, RAIL.spin);
    if (over) c.applyTorque(-c.inertia * (RAIL.pull * over + RAIL.damp * c.w));
  }

  // Snaps when the car has just landed on a timber harder than the ropes hold, or races over it.
  checkLoad(run) {
    const { car } = run, holds = this.strength * (car.spec.maxLanding ?? LANDING.base) / LANDING.base;
    const on = this.timbers.find(b => b.contacts.some(c => c.bodyA.userData?.car || c.bodyB.userData?.car));
    if (!on || car.state !== 'driving') return;
    // Weak gravity makes softer landings.
    const landing = car.landed && this.timbers.includes(car.landed.on) ? car.landed.speed : 0;
    if (landing <= holds * (-run.world.gy / 9.81) ** 0.15 && Math.abs(car.forwardSpeed) <= RACE * holds) return;
    this.broken = true;
    run.events.push({ type: 'snap', x: on.x, y: on.y });
    this.timbers.forEach((b, i) => {
      b.type = 'dynamic';
      b.setMass(8, 1.5);                     // light: they must not carry the car
      b.vx = 0; b.vy = 0;
      b.w = (i % 2 ? 1 : -1) * (0.5 + (i % 5) * 0.4);
    });
  }

  update(dt, run) {
    if (this.broken) return;
    this.checkLoad(run);
    if (this.broken) return;
    this.holdCar(run.car);
    const { knots, timbers } = this, n = timbers.length, mass = run.car.bodies.reduce((m, b) => m + b.mass, 0);
    const weight = -run.world.gy * mass * dt, push = ROPE.push * Math.sqrt(mass / 340);
    // Everything swings slower where gravity is weaker, or the deck would keep throwing the car off.
    const g = -run.world.gy / 9.81, slow = Math.sqrt(g);

    for (const k of knots) k.push = 0;
    timbers.forEach((b, i) => {
      let share = 0;
      for (const c of b.contacts) {
        if (!c.bodyA.userData?.car && !c.bodyB.userData?.car) continue;
        for (const p of c.points) {
          const s = p.normalImpulse / weight, f = clamp((p.x - this.x) / this.pitch - i, 0, 1);
          const lever = LOOSE.tip * (0.5 - f);
          share += s;
          knots[i].push += s * (1 - f + lever); knots[i + 1].push += s * (f - lever);
        }
      }
      if (share > 0 && i !== this.last) {
        this.last = i;
        run.events.push({ type: 'creak', x: b.x, y: b.y, hard: share });
      }
    });

    for (const k of knots) k.load += (clamp(k.push, -MAX.share, MAX.share) - k.load) * Math.min(1, dt / ROPE.yield);

    const force = knots.map((k, j) => {
      if (j === 0 || j === n) return 0;
      const a = knots[j - 1], b = knots[j + 1];
      return g * (ROPE.pull * (a.q - 2 * k.q + b.q) - ROPE.rest * k.q - push * k.load + LOOSE.wind * Math.sin(run.world.time * slow * 1.4 + j * 0.3))
        + slow * (ROPE.smooth * (a.v - 2 * k.v + b.v) - ROPE.damp * k.v);
    });
    knots.forEach((k, j) => {
      k.v = clamp(k.v + force[j] * dt, -MAX.speed, MAX.speed);
      k.q += k.v * dt;
      const tight = MAX.end * Math.min(j, n - j), down = Math.min(MAX.down, tight), up = Math.min(MAX.up, tight);
      if (k.q < -down || k.q > up) { k.q = clamp(k.q, -down, up); k.v = 0; }
    });
    knots.forEach((k, j) => { k.sway = SWAY.high * Math.min(1, Math.min(j, n - j) / SWAY.ends) * Math.sin(j * SWAY.turn - run.world.time * slow * SWAY.speed); });
    timbers.forEach((b, i) => {
      const to = this.place(i);
      b.vx = (to.x - b.x) / dt; b.vy = (to.y - b.y) / dt; b.w = (to.angle - b.angle) / dt;
    });
  }
}
