// Checks the levels of one world. Usage: node tools/checkworld.mjs <world> [levelId]
// For every level: it builds, coins sit 0.3–8 m above the ground, checkpoints are inside,
// the bot finishes it with the starter car at the world's upgrade level (BOT_UPGRADES, raised to
// what the level's upgrade gates need), and every gate stops the bot one upgrade level below.
// Prints bot time vs targetTime, coins and length, and flags anything out of range.
import { Run, STEP } from '../src/game/run.js';
import { CARS } from '../src/cars/specs.js';
import { applyUpgrades } from '../src/cars/upgrades.js';
import { surfaceAt, groundAt } from '../src/game/terrain.js';
import { LEVEL_LIST } from '../src/levels/index.js';
import { worldOf } from '../src/game/progress.js';
import { playLevel } from './cars.mjs';
import { botInput } from '../src/game/bot.js';
import { levelNeeds } from '../src/game/needs.js';
import { HARD } from '../src/levels/gates.js';

// targetTime (third star) must be this many times the bot's time: a good player has to push.
export const TARGET_RANGE = [1.02, 1.15];

// Upgrade level (engine, grip, suspension, air) a player has around each world.
export const BOT_UPGRADES = Object.fromEntries(HARD.slice(1).map((h, i) => [i + 1, h.level]));
export const botUpgrades = (world, needs = {}) => {
  const L = BOT_UPGRADES[world] ?? 0;
  return { engine: Math.max(L, needs.engine ?? 0), grip: Math.max(L, needs.grip ?? 0), suspension: Math.max(L, needs.suspension ?? 0), air: L };
};
export const botCar = (world, needs) => applyUpgrades(CARS.kitrinaki, botUpgrades(world, needs));

// Each upgrade gate, driven by the bot from its sign with one level less than it needs, must
// stop the car inside its zone. Returns problems (empty list = fine).
export function gateProblems(lvl, world) {
  const out = [];
  for (const g of (lvl.objects ?? []).filter(o => o.type === 'gate')) {
    const up = { ...botUpgrades(world, levelNeeds(lvl)), [g.need]: g.level - 1 };
    const run = new Run(lvl, applyUpgrades(CARS.kitrinaki, up), { startX: g.x });
    const end = g.x + g.len;
    while (run.state === 'playing' && run.time < 120 && run.car.chassis.x < end + 5) {
      const i = botInput(run); run.setInput(i.gas, i.brake); run.fixedUpdate(STEP);
    }
    const stopped = run.state !== 'playing' || run.time >= 120 || run.objects.find(o => o.def === g)?.failed;
    if (!stopped) out.push(`gate at x=${g.x} (${g.need} ${g.level}) is passed with ${g.need} ${g.level - 1}`);
  }
  return out;
}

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
  for (const x of lvl.checkpoints ?? []) {
    if (!(x > run.terrain.startX + 10 && x < run.finishX)) out.push(`checkpoint ${x} outside the track`);
    // The car restarts here: no ground (a pit, even with a platform in it) puts it at −Infinity and hangs the game.
    if (!Number.isFinite(groundAt(run.terrain, x).y)) out.push(`checkpoint ${x} over a pit`);
  }
  // Something put in between the two (levels/gates.js withHold, withSpring) would keep the bridge shut for good.
  for (const o of lvl.objects ?? []) if (o.type === 'drawbridge' && o.x - o.button > 40) out.push(`drawbridge at x=${o.x} is ${(o.x - o.button).toFixed(0)} m from its button`);
  if (!lvl.targetTime) out.push('no targetTime');
  return out;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const world = Number(process.argv[2]), only = process.argv[3];
  const levels = LEVEL_LIST.filter(l => worldOf(l.id) === world && (!only || l.id === only));
  if (!levels.length) { console.log(`no levels for world ${world}`); process.exit(1); }
  let bad = 0;
  for (const lvl of levels) {
    const problems = [...levelProblems(lvl), ...gateProblems(lvl, world)];
    const run = playLevel(lvl, botCar(world, levelNeeds(lvl)));
    const r = run.result, len = run.finishX - run.terrain.startX;
    if (run.state !== 'finished') problems.push(`bot ${run.state} at x=${run.car.chassis.x.toFixed(0)} (finish ${run.finishX.toFixed(0)})`);
    else {
      const k = lvl.targetTime / run.time;
      if (k < TARGET_RANGE[0] || k > TARGET_RANGE[1]) problems.push(`targetTime ${lvl.targetTime} is ${k.toFixed(2)}× the bot's ${run.time.toFixed(1)} s (want ${TARGET_RANGE.join('–')}×, ≈ ${Math.ceil(run.time * 1.08)})`);
    }
    if (r.total < 15 || r.total > 60) problems.push(`${r.total} coins (want 15–60)`);
    bad += problems.length > 0;
    const needs = levelNeeds(lvl), kinds = [...new Set((lvl.objects ?? []).map(o => o.type))].join(' ');
    console.log(`${lvl.id} «${lvl.name}» ${len.toFixed(0)} m, bot ${run.state} ${run.time.toFixed(1)} s / target ${lvl.targetTime}, coins ${r.collected}/${r.total}, bonus ${r.bonus}` +
      `${Object.keys(needs).length ? `, needs ${JSON.stringify(needs)}` : ''}${kinds ? ` [${kinds}]` : ''}` +
      (problems.length ? `\n   ✗ ${problems.join('\n   ✗ ')}` : '  ✓'));
  }
  process.exit(bad ? 1 : 0);
}
