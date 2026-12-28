// Escape the lava: an endless road with a wave of lava behind the car that gets faster all the time. It never falls
// further back than LEAD, so nobody can rest; how long you last is how fast your car is on bad ground.
// Score = metres.

import { MiniGame } from './base.js';
import { generateTrack } from '../game/generator.js';
import { STEP } from '../game/run.js';
import { withMedals } from './medals.js';
import { t } from '../core/i18n.js';

const START = -30;       // m behind the car
const LEAD = 70;         // m
const SPEED = 7, GROW = 0.2; // m/s, and m/s more every second
const METRES_PER = 25;   // m per coin

export class LavaChase extends MiniGame {
  constructor(spec, seed) {
    super('lava', { ...generateTrack(seed, 'rush'), name: 'Ξέφυγε από τη λάβα', world: 6, surface: 'rock', flatOut: true }, spec);
    this.startX = this.run.car.chassis.x;
    this.wave = this.startX + START;
    this.elapsed = 0;
  }

  get distance() { return Math.max(0, this.run.car.chassis.x - this.startX); }
  get gap() { return Math.max(0, this.run.car.chassis.x - this.wave); }

  tick() {
    const { run } = this, { car } = run;
    this.elapsed += STEP;
    this.wave += (SPEED + GROW * this.elapsed) * STEP;       // it also rolls over a wreck
    if (run.state !== 'playing') return;
    this.wave = Math.max(this.wave, car.chassis.x - LEAD);
    if (this.wave > car.chassis.x - 1) car.explode('lava');
    if (car.chassis.x > run.terrain.endX - 30) this.over = true;
  }

  get done() { return !!this.over || this.run.state === 'lost'; }

  get hud() { return { time: null, info: t`Λάβα ${Math.round(this.gap)} μ πίσω`, big: t`${Math.round(this.distance)} μ` }; }

  finish(save) {
    const d = Math.round(this.distance), rec = save.minigames.lava, record = d > rec.best;
    rec.best = Math.max(rec.best, d);
    return {
      title: t(this.run.car.cause === 'lava' ? 'Σε έφτασε η λάβα!' : this.over ? 'Ξέφυγες!' : 'Έσκασες!'),
      lines: [t`Απόσταση ${d} μ`, t`Ρεκόρ ${rec.best} μ`], record, ...withMedals(save, 'lava', d, Math.floor(d / METRES_PER)),
    };
  }
}
