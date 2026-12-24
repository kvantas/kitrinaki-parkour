// Coin Rush: a long generated track full of coins, with a fuel gauge. The tank empties in about
// 25 s with the gas held (slower when coasting); fuel cans every 120–200 m give half of it back.
// Out of fuel the car coasts to a stop and the game ends; so does an explosion.
// Score = coins collected; the payout is a fifth of it.

import { MiniGame } from './base.js';
import { generateTrack } from '../game/generator.js';
import { groundAt } from '../game/terrain.js';
import { STEP } from '../game/run.js';
import { earn } from '../game/progress.js';
import { t } from '../core/i18n.js';

export const TANK = 100;
const BURN_GAS = 4, BURN_IDLE = 1.5;  // per second
const CAN_FUEL = 50;
const CAN_REACH = 1.8;                // m from the chassis or a wheel
const CAN_HEIGHT = 1.1;               // m above the ground
const STOPPED = 0.8;                  // m/s: slower than this with an empty tank …
const STOPPED_FOR = 0.6;              // … for this long ends the game
const COINS_PER = 5;                  // coins collected per coin paid

export class CoinRush extends MiniGame {
  constructor(spec, seed) {
    super('coinrush', generateTrack(seed, 'rush'), spec);
    this.fuel = TANK;
    this.startX = this.run.car.chassis.x;
    this.cans = this.trackDef.fuel.map(x => ({ x, y: groundAt(this.run.terrain, x).y + CAN_HEIGHT, got: false }));
    this.stoppedFor = 0;
    this.over = false;
  }

  get distance() { return Math.max(0, this.run.car.chassis.x - this.startX); }

  step(gas, brake) {
    const dry = this.fuel <= 0;
    this.burning = gas && !dry;
    super.step(this.burning, brake && !dry);
  }

  tick() {
    const run = this.run, car = run.car;
    if (run.state !== 'playing') return;
    this.fuel = Math.max(0, this.fuel - (this.burning ? BURN_GAS : BURN_IDLE) * STEP);
    const spots = [car.chassis, ...car.wheels.map(w => w.body)];
    for (const can of this.cans) {
      if (can.got || !spots.some(b => Math.hypot(b.x - can.x, b.y - can.y) < CAN_REACH)) continue;
      can.got = true;
      this.fuel = Math.min(TANK, this.fuel + CAN_FUEL);
      run.events.push({ type: 'coin', x: can.x, y: can.y });
    }
    this.stoppedFor = this.fuel <= 0 && Math.abs(car.forwardSpeed) < STOPPED ? this.stoppedFor + STEP : 0;
    if (this.stoppedFor >= STOPPED_FOR || car.chassis.x > run.terrain.endX - 30) this.over = true;
  }

  get done() { return this.over || this.run.state === 'lost'; }

  get hud() {
    const n = Math.ceil(this.fuel / 12.5);
    return { time: null, info: t`Καύσιμο ${'▮'.repeat(n)}${'▯'.repeat(8 - n)} · ${Math.round(this.distance)} μ`, big: `● ${this.run.coinsCollected}` };
  }

  finish(save) {
    const coins = this.run.coinsCollected, rec = save.minigames.coinrush;
    const record = coins > rec.bestCoins;
    rec.bestCoins = Math.max(rec.bestCoins, coins);
    rec.bestDistance = Math.max(rec.bestDistance, Math.round(this.distance));
    const earned = earn(save, Math.floor(coins / COINS_PER));
    return {
      title: t(this.run.state === 'lost' ? 'Έσκασες!' : this.fuel <= 0 ? 'Τέλος καυσίμου!' : 'Τέλος δρόμου!'),
      lines: [t`Νομίσματα ${coins} · Απόσταση ${Math.round(this.distance)} μ`, t`Ρεκόρ ${rec.bestCoins} νομίσματα · ${rec.bestDistance} μ`, t`1 νόμισμα κάθε ${COINS_PER} που μάζεψες`], earned, record,
    };
  }
}
