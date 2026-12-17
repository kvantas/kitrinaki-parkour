// Plays levels with the bot and prints time, coins and tricks. Usage: node tools/play.mjs [levelId] [-p]
// -p also prints where each piece starts (handy when placing coins).
import { Run, STEP } from '../src/game/run.js';
import { CARS } from '../src/cars/specs.js';
import { botInput } from '../src/game/bot.js';
import { LEVEL_LIST } from '../src/levels/index.js';

const only = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : null;
for (const lvl of LEVEL_LIST) {
  if (only && lvl.id !== only) continue;
  if (process.argv.includes('-p')) {
    let x = lvl.start.x;
    console.log(lvl.pieces.map(p => { const s = `${x}:${p.type}`; x += p.len ?? (p.type === 'loop' ? 4 : 0); return s; }).join('  '));
  }
  const run = new Run(lvl, CARS.kitrinaki);
  const log = [];
  let t = 0, seen = 0;
  while (run.state === 'playing' && t < lvl.targetTime * 3) {
    const i = botInput(run);
    run.setInput(i.gas, i.brake);
    run.fixedUpdate(STEP);
    t += STEP;
    if (run.bonus !== seen) { seen = run.bonus; log.push(...run.popups.filter(p => p.age < 0.05).map(p => p.text)); }
  }
  const r = run.result;
  console.log(`${lvl.id} ${lvl.name}: ${run.state} t=${run.time.toFixed(1)}s (target ${lvl.targetTime}) x=${run.car.chassis.x.toFixed(0)}/${run.finishX.toFixed(0)} coins ${r.collected}/${r.total} bonus ${r.bonus} stars ${r.stars} | ${log.join(', ')}`);
}
