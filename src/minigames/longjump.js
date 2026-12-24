// Long Jump: a run-up with a boost pad, one big kicker and a long gentle landing field with
// distance markers. Score = metres from the lip to where the car first touches down, if it then
// stays upright for 1 s. An explosion (or a car that never takes off) scores nothing.

import { MiniGame } from './base.js';
import { earn } from '../game/progress.js';
import { t } from '../core/i18n.js';

export const LIP_X = 150;          // end of the kicker
export const MARKER_EVERY = 10;    // m
const TIME_LIMIT = 40;             // s
const STAY_UPRIGHT = 1;            // s after touchdown
const COINS_PER = 5;               // m per coin
const RECORD_BONUS = 20;

export const LONG_JUMP_TRACK = {
  id: 'longjump', name: 'Μακροβούτι', world: 1, finishX: 9999, start: { x: 0, y: 0 }, killY: -30, checkpoints: [],
  pieces: [
    { type: 'flat', len: 140 },
    { type: 'kicker', len: 10, rise: 2.5 },
    { type: 'slope', len: 220, rise: -9 },
    { type: 'flat', len: 60 },
  ],
  objects: [{ type: 'boost', x: 100, len: 12, accel: 12, maxSpeed: 28 }],
};

export class LongJump extends MiniGame {
  constructor(spec) {
    super('longjump', LONG_JUMP_TRACK, spec);
    this.phase = 'run';     // 'run' → 'flight' → 'landed'
    this.touchX = null;     // chassis x at the first touchdown
    this.landedAt = 0;
    this.distance = null;   // final result (0 = none)
  }

  // Distance so far: live while flying, fixed after the touchdown.
  get metres() {
    if (this.phase === 'run') return 0;
    return Math.max(0, (this.touchX ?? this.run.car.chassis.x) - LIP_X);
  }

  tick() {
    const run = this.run, c = run.car.chassis;
    if (run.state !== 'playing') return;
    if (this.phase === 'run' && run.car.airborne && c.x > LIP_X) this.phase = 'flight';
    else if (this.phase === 'flight' && !run.car.airborne) {
      this.phase = 'landed';
      this.touchX = c.x;
      this.landedAt = run.time;
    }
    if (this.phase === 'landed' && run.time - this.landedAt >= STAY_UPRIGHT) this.distance = this.metres;
    if (run.time > TIME_LIMIT) this.distance = 0;
  }

  get done() { return this.distance !== null || this.run.state === 'lost'; }

  get hud() {
    return { time: null, info: t('Μακροβούτι'), big: this.phase === 'run' ? '' : t`${this.metres.toFixed(1)} μ` };
  }

  finish(save) {
    const d = Math.round((this.distance ?? 0) * 10) / 10, rec = save.minigames.longjump;
    if (d <= 0) return { title: t('Έχασες!'), lines: [t('Δεν προσγειώθηκες σωστά.')], earned: 0, record: false };
    const record = d > rec.best;
    if (record) rec.best = d;
    const earned = earn(save, Math.floor(d / COINS_PER) + (record ? RECORD_BONUS : 0));
    return { title: t('Τέλεια προσγείωση!'), lines: [t`Απόσταση ${d.toFixed(1)} μ`, t`Ρεκόρ ${rec.best.toFixed(1)} μ`], earned, record };
  }
}
