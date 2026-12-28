// Car bowling: three lanes of ten heavy pins (standing in a row, stacked in a pyramid, behind a jump). The car is the
// ball: a fast and powerful one goes further through them. A pin counts when it is off its place or down.
// Score = pins, plus STRIKE for a lane with all ten.

import { MiniGame } from './base.js';
import { Run, STEP } from '../game/run.js';
import { Polygon } from '../physics/shapes.js';
import { GROUND, CAR } from '../game/layers.js';
import { groundAt } from '../game/terrain.js';
import { totalMass } from '../cars/upgrades.js';
import { withMedals } from './medals.js';
import { t } from '../core/i18n.js';

export const PIN = { w: 0.7, h: 1.3 };   // m
const STRIKE = 3;
const MOVED = 0.8, TILTED = 0.7;         // m, rad
const SETTLE = 3.5, TIME_LIMIT = 25;     // s after the first hit; s for a lane without one
const COINS_PER_PIN = 2;

const PINS_X = 130;
const flatTrack = extra => ({ start: { x: 0, y: 0 }, killY: -20, world: 1, finishX: 9999, checkpoints: [], flatOut: true, ...extra });
const row = Array.from({ length: 10 }, (_, i) => [i * 3, 0]);
const pyramid = [4, 3, 2, 1].flatMap((n, level) => Array.from({ length: n }, (_, i) => [(i + level / 2) * 1.05, level]));
const wall = Array.from({ length: 10 }, (_, i) => [Math.floor(i / 2) * 2.2, i % 2]);

// { track, pins: [dx from PINS_X, how many pins it stands on], mass: kg of a pin for a new Κιτρινάκι }
// The pins weigh in proportion to the car, less for a powerful one, so a light car is not worse off than a heavy one.
export const LANES = [
  { track: flatTrack({ id: 'bowling1', pieces: [{ type: 'flat', len: 260 }] }), pins: row, mass: 200 },
  { track: flatTrack({ id: 'bowling2', world: 3, surface: 'grass', pieces: [{ type: 'flat', len: 260 }], objects: [{ type: 'boost', x: 60, len: 10, accel: 12, maxSpeed: 40 }] }), pins: pyramid, mass: 350 },
  { track: flatTrack({ id: 'bowling3', world: 2, surface: 'rock', pieces: [{ type: 'flat', len: 92 }, { type: 'kicker', len: 10, rise: 1.6 }, { type: 'gap', len: 9 }, { type: 'landing', len: 12, drop: 1.6 }, { type: 'flat', len: 140 }] }), pins: wall, mass: 450 },
];

export class Bowling extends MiniGame {
  constructor(spec, power = 10) {
    super('bowling', LANES[0].track, spec);
    this.weight = totalMass(spec) / 340 * 20 / (10 + power);
    this.downs = [];         // pins of the finished lanes
    this.setUp();
  }

  setUp() {
    const { track, pins, mass } = LANES[this.downs.length], m = mass * this.weight, { world, terrain } = this.run;
    const floor = groundAt(terrain, PINS_X).y;
    this.trackDef = track;
    this.pins = pins.map(([dx, level]) => {
      const x = PINS_X + dx, y = floor + PIN.h * (level + 0.5);
      const body = world.createBody({ x, y, userData: { kind: 'pin' } });
      world.addShape(body, Polygon.box(PIN.w / 2, PIN.h / 2, { friction: 0.6, category: GROUND, mask: GROUND | CAR }));
      body.setMass(m, m * (PIN.w ** 2 + PIN.h ** 2) / 12);
      body.updateTransform();
      return { body, x, y };
    });
    this.sinceHit = null;
  }

  get down() { return this.pins.filter(p => Math.hypot(p.body.x - p.x, p.body.y - p.y) > MOVED || Math.abs(p.body.angle) > TILTED).length; }

  tick() {
    const { run } = this;
    if (this.sinceHit !== null) this.sinceHit += STEP;
    else if (this.pins.some(p => p.body.contacts.some(c => c.bodyA.userData?.car || c.bodyB.userData?.car))) {
      this.sinceHit = 0;
      run.events.push({ type: 'land', x: PINS_X, y: this.pins[0].y, speed: 14 });
    }
    const over = this.sinceHit !== null ? this.sinceHit >= SETTLE : run.time >= TIME_LIMIT || run.state === 'lost';
    if (!over || this.done) return;
    const down = this.down;
    this.downs.push(down);
    this.popups = [{ text: down === 10 ? t('Στράικ!') : t`Κορίνες ${down}/10`, coins: down + (down === 10 ? STRIKE : 0) }];
    if (this.done) return;
    this.run = new Run(LANES[this.downs.length].track, this.spec);
    this.setUp();
  }

  get score() { return this.downs.reduce((s, d) => s + d + (d === 10 ? STRIKE : 0), 0); }
  get done() { return this.downs.length >= LANES.length; }

  get hud() {
    const lane = Math.min(LANES.length, this.downs.length + 1);
    return { time: null, info: t`Διάδρομος ${lane}/${LANES.length} · Πόντοι ${this.score}`, big: this.sinceHit === null || this.done ? '' : `${this.down}/10` };
  }

  finish(save) {
    const score = this.score, rec = save.minigames.bowling, record = score > rec.best;
    rec.best = Math.max(rec.best, score);
    return {
      title: t(this.downs.every(d => d === 10) ? 'Όλα κάτω!' : 'Τέλος παιχνιδιού!'),
      lines: [t`Κορίνες ${this.downs.join(' + ')} · Πόντοι ${score}`, t`Ρεκόρ ${rec.best}`], record, ...withMedals(save, 'bowling', score, score * COINS_PER_PIN),
    };
  }
}
