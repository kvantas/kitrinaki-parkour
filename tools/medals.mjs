// What the bot scores in the mini-games with the cars of the ladder, to set the medals (src/minigames/medals.js).
// Usage: node tools/medals.mjs   (one process per car, all at once)
import { fork } from 'node:child_process';
import { STEP } from '../src/game/run.js';
import { botInput } from '../src/game/bot.js';
import { CARS, CAR_LIST } from '../src/cars/specs.js';
import { applyUpgrades, carPower } from '../src/cars/upgrades.js';
import { LongJump } from '../src/minigames/longjump.js';
import { CoinRush } from '../src/minigames/coinrush.js';
import { Stunt } from '../src/minigames/stunt.js';
import { LavaChase } from '../src/minigames/lava.js';
import { Bowling } from '../src/minigames/bowling.js';

const all = k => ({ engine: k, grip: k, suspension: k, air: k, magnet: k });
const flat = m => ({ gas: !m.run.car.airborne || botInput(m.run).gas, brake: m.run.car.airborne && botInput(m.run).brake });
const spin = () => ({ gas: true, brake: false });

function play(mini, input) {
  for (let s = 0; s < 400 && !mini.done; s += STEP) { const i = input(mini); mini.step(i.gas, i.brake); mini.run.events.length = 0; }
  return mini;
}

if (process.send) {
  const [id, k] = process.argv.slice(2), up = all(Number(k)), spec = applyUpgrades(CARS[id], up), seeds = [1, 2, 3, 4, 5];
  const list = (make, score) => seeds.map(s => Math.round(score(make(s)))).sort((a, b) => a - b).join(' ');
  process.send([`${id} +${k}`.padEnd(15),
    `jump ${play(new LongJump(spec), flat).results.map(Math.round).join(' ')}`.padEnd(20),
    `bowling ${play(new Bowling(spec, carPower(CARS[id], up)), flat).downs.join('+')}`.padEnd(18),
    `stunt ${play(new Stunt(spec), spin).score}`.padEnd(12),
    `lava ${list(s => play(new LavaChase(spec, s), m => botInput(m.run)), m => m.distance)}`.padEnd(32),
    `rush ${list(s => play(new CoinRush(spec, s, carPower(CARS[id], up)), m => botInput(m.run)), m => m.score)}`].join('  '));
} else {
  const rows = [['kitrinaki', 0], ['kitrinaki', 2], ['kitrinaki', 5], ...CAR_LIST.slice(1).flatMap(c => [[c.id, 0], [c.id, 5]])];
  const out = await Promise.all(rows.map(r => new Promise((ok, no) => fork(new URL(import.meta.url), r.map(String)).on('message', ok).on('error', no))));
  console.log(out.join('\n'));
}
