// Rope bridge: loose timbers hanging from ropes across a pit.
//
// The deck is a chain of knots with a timber between every two. Each knot is pulled back by its
// neighbours and by its rest place on a sagging curve. The car's wheels push down the two knots of
// the timber they stand on, more the nearer one, so timbers tip and sink; the push runs along the
// bridge as a wave and comes back from the ends. The timbers are kinematic bodies that follow this
// simulation, so it stays stable whatever the car weighs, and it is the same on every run (ghosts
// and the daily track need that). As neighbours share a knot there are never steps between timbers.

import { Polygon } from '../physics/shapes.js';
import { GROUND, CAR } from './layers.js';
import { groundAt } from './terrain.js';
import { surfaceOpts } from './surfaces.js';

const THICK = 0.24;          // m
const TIMBER = 1.05;         // m from knot to knot
const SAG = 0.05;            // rest sag as a share of the length
// Per unit of timber mass: neighbour pull, pull to the rest place, damping (whole bridge / between
// neighbours). push: m/s² the full weight of a 340 kg car gives a knot (√ of the mass for others)
// yield: s the ropes take to feel a load; without it heavy wheels and deck rock each other for ever
export const ROPE = { pull: 900, rest: 5, damp: 0.6, smooth: 3, push: 65, yield: 0.015 };
// Limits: push in car weights, knot speed (m/s), way from rest (m). Next to the ground the ropes hold tight
// (`end` m more for every knot away from it), or a fast car would run into a steep last timber.
export const MAX = { share: 3, speed: 5, down: 1.5, up: 0.8, end: 0.08 };
// uneven: m the knots lie off the smooth curve · tip: how much a timber tips about its middle under a
// wheel (its far end lifts) · wind: m/s², a slow breeze that never lets it hang still
export const LOOSE = { uneven: 0.04, tip: 1, wind: 0.7 };
// The deck writhes: a wave of `high` m runs along it, `turn` rad per knot (about two wheelbases long, so
// it lifts the nose and the tail of a car in turn) and `speed` rad/s (negative: towards the car). It
// dies out over `ends` knots at both ends.
export const SWAY = { high: 0.2, turn: 1.1, speed: -2, ends: 7 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class RopeBridge {
  constructor(world, terrain, d) {
    const n = Math.max(6, Math.round(d.len / TIMBER)), sag = d.sag ?? d.len * SAG;
    const left = groundAt(terrain, d.x - 0.05).y, right = groundAt(terrain, d.x + d.len + 0.05).y;
    this.x = d.x;
    this.pitch = d.len / n;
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

  update(dt, run) {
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
