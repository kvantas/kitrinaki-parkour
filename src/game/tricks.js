// Trick detection, fed once per physics step. Pure: no physics objects.
//
//   update(dt, { airborne, angle, groundAngle, wheels, exploded }) → [event]
//
// Events are only produced on a SAFE landing (after the car touched down and,
// for the perfect-landing check, both wheels did within 0.15 s). An explosion
// at any point throws away everything pending.
//   { type: 'flip', n, label, coins }   n > 0 = backflip (nose up and over), n < 0 = frontflip
//   { type: 'air', label, coins }       airtime > 1 s
//   { type: 'perfect', label, coins }   both wheels down together, chassis parallel to the ground

import { t } from '../core/i18n.js';

const TAU = 2 * Math.PI;
const MIN_AIR = 0.3;           // s; shorter hops (bumps) are not tricks
const BIG_AIR = 1.0;           // s
const PERFECT_MIN_AIR = 0.5;   // s
const PERFECT_WINDOW = 0.15;   // s between the two wheels touching
const PERFECT_ANGLE = 0.15;    // rad
const FLIP_TOLERANCE = 0.9;    // a turn counts from 90 % of 2π

const COINS = { flip: 10, airPer: 1, airStep: 0.5, perfect: 5 };

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Tricks {
  constructor() { this.reset(); }

  reset() {
    this.air = 0;       // current airtime
    this.rot = 0;       // chassis rotation accumulated while airborne (rad, CCW +)
    this.prev = null;   // last chassis angle
    this.pending = null; // landing waiting for its perfect-landing verdict
  }

  update(dt, { airborne, angle, groundAngle = 0, wheels = 0, exploded = false }) {
    if (exploded) { this.reset(); return []; }
    const d = this.prev === null ? 0 : wrap(angle - this.prev);
    this.prev = angle;
    const out = [];

    if (airborne) {
      if (this.pending) this.settle(out, false);
      this.air += dt;
      this.rot += d;
      return out;
    }
    if (this.air >= MIN_AIR) this.pending = { air: this.air, rot: this.rot, t: 0 };
    this.air = 0; this.rot = 0;

    const p = this.pending;
    if (p) {
      p.t += dt;
      if (wheels === 2) {
        this.settle(out, p.air >= PERFECT_MIN_AIR && Math.abs(wrap(angle - groundAngle)) < PERFECT_ANGLE);
      } else if (p.t > PERFECT_WINDOW) this.settle(out, false);
    }
    return out;
  }

  settle(out, perfect) {
    const { air, rot } = this.pending;
    this.pending = null;
    const n = Math.sign(rot) * Math.floor(Math.abs(rot) / TAU + (1 - FLIP_TOLERANCE));
    if (n) {
      out.push({
        type: 'flip', n, coins: COINS.flip * Math.abs(n),
        label: t(n > 0 ? 'Ανάποδη τούμπα' : 'Μπροστινή τούμπα') + (Math.abs(n) > 1 ? ` ×${Math.abs(n)}` : ''),
      });
    }
    if (air > BIG_AIR) {
      out.push({ type: 'air', label: t('Πτήση!'), coins: COINS.airPer * (1 + Math.floor((air - BIG_AIR) / COINS.airStep)) });
    }
    if (perfect) out.push({ type: 'perfect', label: t('Τέλεια προσγείωση!'), coins: COINS.perfect });
  }
}
