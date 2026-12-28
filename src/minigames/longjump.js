// Long Jump: a run-up with boost pads and a kicker over a ski-jump hill with distance markers. Three jumps, the best
// counts. A jump = metres from the lip to where the car first touches down, plus FLIP m for every flip on the way
// and PERFECT m for a perfect landing, if the car then stays upright for 1 s. The pads push every car a share past
// its own top speed, so a faster car flies further, and its suspension has to take the landing.

import { MiniGame } from './base.js';
import { Run } from '../game/run.js';
import { withMedals } from './medals.js';
import { t } from '../core/i18n.js';

export const LIP_X = 150;          // end of the kicker
export const MARKER_EVERY = 10;    // m
export const JUMPS = 3;
const TIME_LIMIT = 40;             // s
const STAY_UPRIGHT = 1;            // s after touchdown
const GRAZE = 8;                   // m past the lip where a tail that brushes the edge is not a landing yet
const FLIP = 15, PERFECT = 5;      // m
const COINS_PER = 2;               // m per coin
const PUSH = 1.35;                 // × the car's top speed

const trackFor = spec => ({
  id: 'longjump', name: 'Μακροβούτι', world: 3, surface: 'grass', finishX: 9999, start: { x: 0, y: 0 }, killY: -160, checkpoints: [],
  pieces: [
    { type: 'flat', len: 140 },
    { type: 'kicker', len: 10, rise: 2.2 },
    { type: 'slope', len: 320, rise: -86, surface: 'snow' },
    { type: 'landing', len: 120, drop: 20, surface: 'snow' },
    { type: 'flat', len: 90, surface: 'snow' },
  ],
  objects: [40, 80, 118].map(x => ({ type: 'boost', x, len: 12, accel: 14, maxSpeed: PUSH * spec.engine.maxWheelSpeed * spec.wheels[0].radius })),
  coins: [20, 40, 60, 80, 100].map((d, i) => ({ x: LIP_X + d, h: 5 + i * 0.6 })),
});

export class LongJump extends MiniGame {
  constructor(spec) {
    super('longjump', trackFor(spec), spec);
    this.results = [];      // m of the finished jumps
    this.reset();
  }

  reset() {
    this.phase = 'run';     // 'run' → 'flight' → 'landed'
    this.touchX = null;     // chassis x at the first touchdown
    this.landedAt = 0;
    this.extra = 0;         // m from tricks
  }

  // Distance so far: live while flying, fixed after the touchdown.
  get metres() {
    if (this.phase === 'run') return 0;
    return Math.max(0, (this.touchX ?? this.run.car.chassis.x) - LIP_X) + this.extra;
  }

  step(gas, brake) {
    const seen = this.run.events.length;
    super.step(gas, brake);
    this.popups = this.popups.filter(p => !p.shown);
    for (const e of this.run.events.slice(seen)) {
      const metres = e.type !== 'trick' || this.phase === 'run' ? 0 : e.kind === 'flip' ? FLIP * Math.abs(e.n) : e.kind === 'perfect' ? PERFECT : 0;
      if (metres) { this.extra += metres; this.popups.push({ text: e.label, coins: metres }); }
    }
    const { run } = this;
    if (run.state === 'lost' || run.time > TIME_LIMIT) this.next(0);
    else if (this.phase === 'landed' && run.state === 'playing' && run.time - this.landedAt >= STAY_UPRIGHT) this.next(this.metres);
  }

  tick() {
    const run = this.run, c = run.car.chassis;
    if (run.state !== 'playing') return;
    if (this.phase === 'run' && run.car.airborne && c.x > LIP_X) this.phase = 'flight';
    else if (this.phase === 'flight' && !run.car.airborne && c.x > LIP_X + GRAZE) {
      this.phase = 'landed';
      this.touchX = c.x;
      this.landedAt = run.time;
    }
  }

  next(metres) {
    if (this.done) return;
    this.results.push(Math.round(metres * 10) / 10);
    if (this.done) return;
    this.run = new Run(this.trackDef, this.spec);
    this.reset();
  }

  get best() { return Math.max(0, ...this.results); }
  get done() { return this.results.length >= JUMPS; }

  get hud() {
    const n = Math.min(JUMPS, this.results.length + 1);
    return { time: null, info: this.best ? t`Άλμα ${n}/${JUMPS} · Καλύτερο ${this.best.toFixed(1)} μ` : t`Άλμα ${n}/${JUMPS}`, big: this.phase === 'run' ? '' : t`${this.metres.toFixed(1)} μ` };
  }

  finish(save) {
    const d = this.best, rec = save.minigames.longjump;
    const jumps = t`Άλματα: ${this.results.map(v => v.toFixed(1)).join(' · ')}`;
    if (d <= 0) return { title: t('Έχασες!'), lines: [t('Δεν προσγειώθηκες σωστά.')], earned: 0, record: false };
    const record = d > rec.best;
    if (record) rec.best = d;
    return { title: t`${d.toFixed(1)} μ!`, lines: [jumps, t`Ρεκόρ ${rec.best.toFixed(1)} μ`], record, ...withMedals(save, 'longjump', d, Math.floor(d / COINS_PER)) };
  }
}
