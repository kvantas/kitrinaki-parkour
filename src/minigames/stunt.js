// Stunt challenge: 60 s on a closed stunt park, a valley of ramps that face each other, with a
// pit, a boost pad and springs. Points per trick. Tricks in a row (less than COMBO_TIME s apart) multiply their
// points, up to ×MAX_COMBO, and every flip adds FLIP_TIME s to the clock, up to MAX_TIME in all. An explosion
// ends the combo and respawns the car at the start after the blast (it costs time, not the game).

import { MiniGame } from './base.js';
import { Run, STEP } from '../game/run.js';
import { withMedals } from './medals.js';
import { t } from '../core/i18n.js';

export const TIME_LIMIT = 60, FLIP_TIME = 2, MAX_TIME = 90; // s
export const COMBO_TIME = 5, MAX_COMBO = 5;
const AIR_POINTS = 30, PERFECT_POINTS = 50, FLIP_POINTS = 100;
const POINTS_PER_COIN = 60;

// n flips pay 100 · (1 + 2 + … + n): a double flip is worth three single ones.
export const flipPoints = n => FLIP_POINTS * n * (n + 1) / 2;

export const STUNT_TRACK = {
  id: 'stunt', name: 'Ακροβατικά', world: 4, finishX: 9999, start: { x: 0, y: 5 }, killY: -12, checkpoints: [],
  pieces: [
    { type: 'flat', len: 14 },
    { type: 'landing', len: 16, drop: 5 },     // left quarter-pipe (the car starts on its deck)
    { type: 'flat', len: 40 },
    { type: 'kicker', len: 12, rise: 3.5 },
    { type: 'gap', len: 10 },
    { type: 'landing', len: 14, drop: 3.5 },
    { type: 'flat', len: 30 },
    { type: 'kicker', len: 18, rise: 5 },      // big right ramp
    { type: 'flat', len: 40 },
  ],
  objects: [
    { type: 'boost', x: 34, len: 6, accel: 12, maxSpeed: 24 },
    { type: 'spring', x: 56, len: 2, speed: 15 },
    { type: 'spring', x: 118, len: 2, speed: 15 },
  ],
};

export class Stunt extends MiniGame {
  constructor(spec) {
    super('stunt', STUNT_TRACK, spec);
    this.elapsed = 0;
    this.limit = TIME_LIMIT;
    this.score = 0;
    this.combo = 0;         // tricks in a row
    this.idle = 0;          // s on the ground since the last one
  }

  step(gas, brake) {
    const seen = this.run.events.length;
    super.step(gas, brake);
    this.elapsed += STEP;
    if (!this.run.car.airborne) this.idle += STEP;
    if (this.idle > COMBO_TIME || this.run.state !== 'playing') this.combo = 0;
    this.popups = this.popups.filter(p => !p.shown);
    for (const e of this.run.events.slice(seen)) if (e.type === 'trick') this.award(e);
    if (this.run.state === 'lost' && !this.done) this.run = new Run(this.trackDef, this.spec);
  }

  award(e) {
    const flips = e.kind === 'flip' ? Math.abs(e.n) : 0;
    this.combo = Math.min(MAX_COMBO, this.combo + 1);
    this.idle = 0;
    const points = this.combo * (flips ? flipPoints(flips) : e.kind === 'air' ? AIR_POINTS : PERFECT_POINTS);
    this.limit = Math.min(MAX_TIME, this.limit + FLIP_TIME * flips);
    this.score += points;
    this.popups.push({ text: this.combo > 1 ? `${e.label} ×${this.combo}` : e.label, coins: points }); // "coins" = what the popup shows after the label
  }

  get done() { return this.elapsed >= this.limit; }

  get hud() { return { time: Math.max(0, this.limit - this.elapsed), info: this.combo > 1 ? t`Σερί ×${this.combo}` : t('Ακροβατικά'), big: `${this.score}` }; }

  finish(save) {
    const rec = save.minigames.stunt, record = this.score > rec.best;
    rec.best = Math.max(rec.best, this.score);
    return { title: t('Τέλος χρόνου!'), lines: [t`Πόντοι ${this.score}`, t`Ρεκόρ ${rec.best}`], record, ...withMedals(save, 'stunt', this.score, Math.floor(this.score / POINTS_PER_COIN)) };
  }
}
