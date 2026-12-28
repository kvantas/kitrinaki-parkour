// Measures the levels with the bot and writes src/levels/tuned.js. Run it after changing cars, upgrades, bridges
// or tracks: node tools/tune.mjs [--check]   (--check only prints; one process per world, all at once)
//   BRIDGE_SPEEDS  m/s at which the car of that world crosses each crumbling bridge, from the start or from a
//                  standstill at the flag before it, whichever is slower (levels/gates.js collapse
//                  turns it into how fast the bridge falls)
//   TARGET_TIMES   s for the third star: TIME × the bot's time
import { fork } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { Run, STEP } from '../src/game/run.js';
import { botInput } from '../src/game/bot.js';
import { LEVEL_LIST } from '../src/levels/index.js';
import { collapse } from '../src/levels/gates.js';
import { levelNeeds } from '../src/game/needs.js';
import { botCar } from './checkworld.mjs';

const TIME = 1.08;
const round1 = v => Math.round(v * 10) / 10;

function play(def, spec, each = () => {}, startX, until = Infinity) {
  const run = new Run(def, spec, startX && { startX });
  while (run.state === 'playing' && run.time < 400 && run.car.chassis.x < until) { const i = botInput(run); run.setInput(i.gas, i.brake); run.fixedUpdate(STEP); each(run); }
  return run;
}

function measure(def) {
  const world = Number(def.id[0]), spec = botCar(world, levelNeeds(def)), isBridge = o => o.type === 'bridge';
  const whole = { ...def, objects: def.objects.map(o => (isBridge(o) ? { ...o, delay: 1e6 } : o)) };
  const bridges = def.objects.filter(isBridge);
  const crossing = (startX, until) => {
    const seen = bridges.map(() => ({ from: null, to: null }));
    if (bridges.length) play(whole, spec, run => bridges.forEach((o, i) => {
      const x = run.car.chassis.x, s = seen[i];
      if (x > o.x) s.from ??= run.time;
      if (x > o.x + o.len) s.to ??= run.time;
    }), startX, until);
    return seen.map((s, i) => (s.to && bridges[i].x > (startX ?? 0) ? bridges[i].len / (s.to - s.from) : Infinity));
  };
  const all = [crossing(), ...def.checkpoints.map(x => crossing(x, x + 200))];
  const speeds = bridges.map((_, i) => { const v = Math.min(...all.map(a => a[i])); return Number.isFinite(v) ? round1(v) : 0; });
  let k = 0;
  const run = play({ ...def, objects: def.objects.map(o => (isBridge(o) ? { ...o, ...collapse(world, o.len, speeds[k++]) } : o)) }, spec);
  return { id: def.id, speeds, state: run.state, cause: run.car.cause, x: Math.round(run.car.chassis.x), time: run.time };
}

if (process.send) {
  process.send(LEVEL_LIST.filter(l => l.id[0] === process.argv[2]).map(measure));
} else {
  const all = (await Promise.all([1, 2, 3, 4, 5, 6].map(w => new Promise((ok, no) => fork(new URL(import.meta.url), [String(w)]).on('message', ok).on('error', no))))).flat();
  const failed = all.filter(r => r.state !== 'finished');
  for (const r of all) console.log(`${r.id} ${r.state} ${r.time.toFixed(1)} s${r.state === 'finished' ? '' : ` ✗ ${r.cause ?? 'stuck'} at x=${r.x}`}${r.speeds.length ? `  bridges ${r.speeds.join(', ')} m/s` : ''}`);
  const table = (name, entries) => `export const ${name} = {\n${entries.map(([k, v]) => `  '${k}': ${JSON.stringify(v).replaceAll(',', ', ')},`).join('\n')}\n};\n`;
  if (!process.argv.includes('--check')) writeFileSync(new URL('../src/levels/tuned.js', import.meta.url),
    `// Written by tools/tune.mjs, which says what the numbers are. Do not edit by hand.\n\n${table('TARGET_TIMES', all.map(r => [r.id, Math.ceil(r.time * TIME)]))}\n${table('BRIDGE_SPEEDS', all.filter(r => r.speeds.length).map(r => [r.id, r.speeds]))}`);
  if (failed.length) { console.log(`${failed.length} levels are not finished by the bot`); process.exit(1); }
}
