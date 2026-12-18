// Checks the levels of one world. Usage: node tools/checkworld.mjs <world> [levelId]
// For every level: it builds, coins sit 0.3–8 m above the ground, checkpoints are inside,
// and the bot finishes it with the starter car at the world's upgrade level (BOT_UPGRADES).
// Prints bot time vs targetTime, coins and length, and flags anything out of range.
import { Run } from '../src/game/run.js';
import { CARS } from '../src/cars/specs.js';
import { applyUpgrades } from '../src/cars/upgrades.js';
import { surfaceAt } from '../src/game/terrain.js';
import { LEVEL_LIST } from '../src/levels/index.js';
import { worldOf } from '../src/game/progress.js';
import { playLevel } from './cars.mjs';

// Upgrade level (engine, grip, suspension, air) a player has around each world.
export const BOT_UPGRADES = { 1: 0, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3 };
export const botCar = world => {
  const L = BOT_UPGRADES[world] ?? 0;
  return applyUpgrades(CARS.kitrinaki, { engine: L, grip: L, suspension: L, air: L });
};

// Problems with a level's data (empty list = fine).
export function levelProblems(lvl) {
  const out = [];
  const run = new Run(lvl, CARS.kitrinaki);
  if (!run.coins.length) out.push('no coins');
  for (const c of run.coins) {
    const h = c.y - surfaceAt(run.terrain, c.x);
    if (!(h >= 0.3 && h <= 8)) out.push(`coin at x=${c.x.toFixed(1)} is ${h.toFixed(2)} m above the ground`);
  }
  if (run.finishX < run.terrain.startX + 100) out.push('finish too close to the start');
  for (const x of lvl.checkpoints ?? []) if (!(x > run.terrain.startX + 10 && x < run.finishX)) out.push(`checkpoint ${x} outside the track`);
  if (!lvl.targetTime) out.push('no targetTime');
  return out;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const world = Number(process.argv[2]), only = process.argv[3];
  const levels = LEVEL_LIST.filter(l => worldOf(l.id) === world && (!only || l.id === only));
  if (!levels.length) { console.log(`no levels for world ${world}`); process.exit(1); }
  const spec = botCar(world);
  let bad = 0;
  for (const lvl of levels) {
    const problems = levelProblems(lvl);
    const run = playLevel(lvl, spec);
    const r = run.result, len = run.finishX - run.terrain.startX;
    if (run.state !== 'finished') problems.push(`bot ${run.state} at x=${run.car.chassis.x.toFixed(0)} (finish ${run.finishX.toFixed(0)})`);
    else {
      const k = lvl.targetTime / run.time;
      if (k < 1.08 || k > 1.45) problems.push(`targetTime ${lvl.targetTime} is ${k.toFixed(2)}× the bot's ${run.time.toFixed(1)} s (want 1.1–1.4×)`);
    }
    if (r.total < 15 || r.total > 60) problems.push(`${r.total} coins (want 15–60)`);
    bad += problems.length > 0;
    console.log(`${lvl.id} «${lvl.name}» ${len.toFixed(0)} m, bot ${run.state} ${run.time.toFixed(1)} s / target ${lvl.targetTime}, coins ${r.collected}/${r.total}, bonus ${r.bonus}` +
      (problems.length ? `\n   ✗ ${problems.join('\n   ✗ ')}` : '  ✓'));
  }
  process.exit(bad ? 1 : 0);
}
