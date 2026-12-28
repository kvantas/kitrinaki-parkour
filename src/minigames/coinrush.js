// Coin Rush: a long generated track full of coins, with a fuel gauge. The tank empties in about 25 s with the gas held
// (slower when coasting; a more powerful car has a bigger one); fuel cans every 120–200 m give some of it back.
// Coins picked up one after the other build a combo: every COMBO_STEP of them raise what each is worth, up to
// ×MAX_COMBO, and a gap of COMBO_TIME s ends it. Out of fuel the car coasts to a stop and the game ends; so does an
// explosion. Score = points of the coins.

import { MiniGame } from './base.js';
import { generateTrack } from '../game/generator.js';
import { groundAt } from '../game/terrain.js';
import { STEP } from '../game/run.js';
import { withMedals } from './medals.js';
import { t } from '../core/i18n.js';

export const TANK = 100;
const TANK_PER_POWER = 1.5;           // more fuel for each point of power over the weakest car
const BURN_GAS = 4, BURN_IDLE = 1.5;  // per second
const CAN_FUEL = 28;                  // a slow car burns more than that from one can to the next
const CAN_REACH = 1.8;                // m from the chassis or a wheel
const CAN_HEIGHT = 1.1;               // m above the ground
const STOPPED = 0.8;                  // m/s: slower than this with an empty tank …
const STOPPED_FOR = 0.6;              // … for this long ends the game, and so do
const ROLLING = 10;                   // s without fuel (a car can rock in a dip for ever)
export const COMBO_STEP = 8, MAX_COMBO = 5, COMBO_TIME = 2;
const POINTS_PER = 25;                // points per coin paid

export class CoinRush extends MiniGame {
  constructor(spec, seed, power = 10) {
    super('coinrush', { ...generateTrack(seed, 'rush'), flatOut: true }, spec);
    this.tank = TANK + TANK_PER_POWER * Math.max(0, power - 10);
    this.fuel = this.tank;
    this.startX = this.run.car.chassis.x;
    this.cans = this.trackDef.fuel.map(x => ({ x, y: groundAt(this.run.terrain, x).y + CAN_HEIGHT, got: false }));
    this.stoppedFor = 0;
    this.dryFor = 0;
    this.over = false;
    this.score = 0;
    this.chain = 0;       // coins in a row
    this.idle = 0;        // s since the last one
  }

  get distance() { return Math.max(0, this.run.car.chassis.x - this.startX); }
  get combo() { return Math.min(MAX_COMBO, 1 + Math.floor(this.chain / COMBO_STEP)); }

  step(gas, brake) {
    const dry = this.fuel <= 0, before = this.run.coinsCollected;
    this.burning = gas && !dry;
    this.popups = this.popups.filter(p => !p.shown);
    super.step(this.burning, brake && !dry);
    this.count(this.run.coinsCollected - before);
  }

  count(coins) {
    this.idle = coins ? 0 : this.idle + STEP;
    if (this.idle > COMBO_TIME) this.chain = 0;
    for (let i = 0; i < coins; i++) {
      const was = this.combo;
      this.chain++;
      this.score += this.combo;
      if (this.combo > was) this.popups.push({ text: t`Σερί ×${this.combo}`, coins: this.combo });
    }
  }

  tick() {
    const run = this.run, car = run.car;
    if (run.state !== 'playing') return;
    this.fuel = Math.max(0, this.fuel - (this.burning ? BURN_GAS : BURN_IDLE) * STEP);
    const spots = [car.chassis, ...car.wheels.map(w => w.body)];
    for (const can of this.cans) {
      if (can.got || !spots.some(b => Math.hypot(b.x - can.x, b.y - can.y) < CAN_REACH)) continue;
      can.got = true;
      this.fuel = Math.min(this.tank, this.fuel + CAN_FUEL);
      run.events.push({ type: 'coin', x: can.x, y: can.y });
    }
    this.stoppedFor = this.fuel <= 0 && Math.abs(car.forwardSpeed) < STOPPED ? this.stoppedFor + STEP : 0;
    this.dryFor = this.fuel <= 0 ? this.dryFor + STEP : 0;
    if (this.stoppedFor >= STOPPED_FOR || this.dryFor >= ROLLING || car.chassis.x > run.terrain.endX - 30) this.over = true;
  }

  get done() { return this.over || this.run.state === 'lost'; }

  get hud() {
    const n = Math.ceil(8 * this.fuel / this.tank);
    return { time: null, info: t`Καύσιμο ${'▮'.repeat(n)}${'▯'.repeat(8 - n)} · ${Math.round(this.distance)} μ`, big: this.combo > 1 ? `${this.score} ×${this.combo}` : `${this.score}` };
  }

  finish(save) {
    const { score } = this, coins = this.run.coinsCollected, rec = save.minigames.coinrush;
    const record = score > rec.best;
    rec.best = Math.max(rec.best, score);
    rec.bestCoins = Math.max(rec.bestCoins, coins);
    rec.bestDistance = Math.max(rec.bestDistance, Math.round(this.distance));
    return {
      title: t(this.run.state === 'lost' ? 'Έσκασες!' : this.fuel <= 0 ? 'Τέλος καυσίμου!' : 'Τέλος δρόμου!'),
      lines: [t`Πόντοι ${score} · Νομίσματα ${coins} · Απόσταση ${Math.round(this.distance)} μ`, t`Ρεκόρ ${rec.best}`], record,
      ...withMedals(save, 'coinrush', score, Math.floor(score / POINTS_PER)),
    };
  }
}
