// Daily gift, achievements, the next-goal hint, and a balance check with a simulated player.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSave } from '../src/core/save.js';
import { missingNeeds } from '../src/game/needs.js';
import { LOGIN_REWARDS, claimLogin, checkAchievements, nextGoal, nextCar, goalText, previousDay } from '../src/game/meta.js';
import { ACHIEVEMENTS } from '../src/game/achievements.js';
import { earn, isUnlocked, STAR_BONUS } from '../src/game/progress.js';
import { spin, addTickets, spinsLeft } from '../src/game/wheel.js';
import { mulberry32 } from '../src/core/rng.js';
import { buyCar, buyUpgrade, upgradeLevel } from '../src/game/shop.js';
import { CAR_LIST } from '../src/cars/specs.js';
import { UPGRADES, MAX_LEVEL } from '../src/cars/upgrades.js';
import { LEVEL_LIST } from '../src/levels/index.js';
import { resolveCoins, buildTerrain } from '../src/game/terrain.js';

test('claimLogin: first claim, same day twice, consecutive days', () => {
  const s = defaultSave();
  const first = claimLogin(s, 20260301);
  assert.deepEqual([first.day, first.reward, s.coins], [1, LOGIN_REWARDS[0], LOGIN_REWARDS[0]]);
  assert.equal(first.rewards.length, 7);
  assert.equal(claimLogin(s, 20260301), null);
  assert.equal(s.coins, 20);
  assert.equal(claimLogin(s, 20260302).day, 2);
  assert.equal(s.coins, LOGIN_REWARDS[0] + LOGIN_REWARDS[1]);
  assert.equal(s.stats.coinsEarned, s.coins); // went through earn
});

test('claimLogin: a gap resets the streak but keeps the best', () => {
  const s = defaultSave();
  for (const d of [20260301, 20260302, 20260303]) claimLogin(s, d);
  assert.equal(claimLogin(s, 20260305).day, 1);
  assert.deepEqual([s.meta.login.streak, s.meta.login.best], [1, 3]);
});

test('claimLogin: streaks cross month, year and leap-day ends', () => {
  for (const [a, b] of [[20260131, 20260201], [20261231, 20270101], [20240228, 20240229], [20240229, 20240301], [20230228, 20230301]]) {
    const s = defaultSave();
    claimLogin(s, a);
    assert.equal(claimLogin(s, b).day, 2, `${a} → ${b}`);
  }
  assert.equal(previousDay(20230301), 20230228);
  assert.equal(previousDay(20240301), 20240229);
  assert.equal(previousDay(20240101), 20231231);
});

test('claimLogin: pays the day-7 amount from day 7 on, and ignores a clock that went back', () => {
  const s = defaultSave();
  let r;
  for (let d = 1; d <= 9; d++) r = claimLogin(s, 20260300 + d);
  assert.equal(r.day, 9);
  assert.equal(r.reward, LOGIN_REWARDS[6]);
  assert.equal(s.coins, LOGIN_REWARDS.reduce((a, b) => a + b) + 2 * LOGIN_REWARDS[6]);
  assert.equal(claimLogin(s, 20260301), null);
});

test('achievements: unique ids, sensible rewards, all start undone on a new save', () => {
  assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, ACHIEVEMENTS.length);
  const s = defaultSave();
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.reward >= 20 && a.reward <= 300 && a.goal > 0, a.id);
    assert.ok(a.value(s) < a.goal, `${a.id} is done on a new save`);
  }
});

test('checkAchievements: pays once, idempotent, reports only the new ones', () => {
  const s = defaultSave();
  assert.deepEqual(checkAchievements(s), []);
  s.stats.finishes = 1;
  s.stats.flips = 10;
  const got = checkAchievements(s);
  assert.deepEqual(got.map(a => a.id).sort(), ['finish1', 'flips10']);
  assert.equal(s.coins, 40);
  assert.deepEqual(checkAchievements(s), []);
  assert.equal(s.coins, 40);
  assert.deepEqual([...s.meta.achievements].sort(), ['finish1', 'flips10']);
});

test('checkAchievements: an old save gets everything it already met on the first check', () => {
  const s = defaultSave();
  Object.assign(s.stats, { finishes: 12, flips: 120, distance: 15000, explosions: 12, bestFlip: 2 });
  const ids = checkAchievements(s).map(a => a.id);
  for (const id of ['finish1', 'finish10', 'flips10', 'flips100', 'double', 'km10', 'boom10']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('triple'));
});

test('achievements: world, car and mini-game values', () => {
  const s = defaultSave();
  const w1 = LEVEL_LIST.filter(l => l.id.startsWith('1-'));
  for (const l of w1) s.levels[l.id] = { stars: 1, bestTime: 50, bestCoins: 1 };
  s.cars.owned = CAR_LIST.map(c => c.id);
  for (const u of UPGRADES) s.upgrades[`tzip.${u.id}`] = MAX_LEVEL;
  s.minigames.longjump.best = 80;
  s.minigames.stunt.best = 1499;
  s.minigames.coinrush.bestCoins = 100;
  const ids = checkAchievements(s).map(a => a.id);
  for (const id of ['world1', 'carsAll', 'cars3', 'maxed', 'jump80', 'rush100']) assert.ok(ids.includes(id), id);
  for (const id of ['world2', 'stunt1500']) assert.ok(!ids.includes(id), id);
});

test('nextGoal: cheapest of the selected car upgrades and the cars you can buy', () => {
  const s = defaultSave();
  let g = nextGoal(s);
  assert.equal(g.price, 40);
  assert.equal(g.short, 40);
  assert.match(g.label, /^\S+ 1 \(Κιτρινάκι\)$/);
  assert.match(goalText(g), /^Επόμενο: .* — λείπουν ● 40$/);
  s.coins = 100;
  g = nextGoal(s);
  assert.equal(g.short, 0);
  assert.match(goalText(g), /^Μπορείς να πάρεις: .*!$/);
});

test('nextGoal: a car can be next, secret cars only when unlocked, null when all is bought', () => {
  const s = defaultSave();
  for (const u of UPGRADES) s.upgrades[`kitrinaki.${u.id}`] = MAX_LEVEL;
  assert.equal(nextGoal(s).label, 'Τζιπ');
  s.coins = 1e6;
  for (const c of CAR_LIST.filter(c => !c.secret)) buyCar(s, c.id);
  s.stats.flips = 50;
  assert.equal(nextGoal(s).label, 'Μπανιέρα');
  assert.equal(nextGoal(s).price, 0);
  for (const c of CAR_LIST) {
    buyCar(s, c.id);
    s.cars.selected = c.id;
    for (const u of UPGRADES) for (let i = 0; i < MAX_LEVEL; i++) buyUpgrade(s, c.id, u.id);
  }
  assert.equal(nextGoal(s), null);
});

// ---- Balance: a deterministic player through all 48 levels (no physics) ----
// The income model of economy.test.js: each level is cleared once (its coins + TRICKS + 3 stars) and
// replayed once (85 % of its coins + TRICKS). Also a mini-game every 4 levels (40 coins) and a login every
// 2 levels with an unbroken streak, a spin of the wheel a day and one for each world and some medals. The selected car is always the newest paid car.
// Two players: the upgrader greedily buys whatever nextGoal names (so it maxes a car before the next);
// the collector buys the next car as soon as it can, and upgrades only up to level 2 meanwhile.
// Both buy the upgrade level a gate needs (nextGoal names it first). `blocked` counts levels
// reached without the Κιτρινάκι upgrade their gates need or the power their world asks for (the player would
// have to grind).
const TRICKS = 25, MINI_COINS = 40;
function simulate(collector = false) {
  const income = LEVEL_LIST.map(l => {
    const c = resolveCoins(buildTerrain(l), l.coins).length;
    return Math.round(c + TRICKS + 3 * STAR_BONUS + 0.85 * c + TRICKS);
  });
  const avg = income.reduce((a, b) => a + b) / income.length;
  const s = defaultSave(), luck = mulberry32(3);
  let day = 20260101, metaCoins = 0, sinceBuy = 0;
  const out = { avg, worstUpgrade: 0, drySpell: 0, carsAtWorldEnd: [], blocked: [] };
  const check = () => { for (const a of checkAchievements(s)) metaCoins += a.reward; };
  const paidCars = () => s.cars.owned.filter(id => CAR_LIST.find(c => c.id === id).price > 0).length;

  LEVEL_LIST.forEach((l, i) => {
    if (missingNeeds(s, l).length || !isUnlocked(s, l.id)) out.blocked.push(l.id);
    earn(s, income[i]);
    if (i % 4 === 3) { earn(s, MINI_COINS); s.stats.minis++; }
    s.levels[l.id] = { stars: 3, bestTime: 50, bestCoins: 1 };
    const st = s.stats;
    st.runs += 2; st.finishes += 2; st.flips += 3; st.perfects++; st.explosions += 2;
    st.bestFlip = Math.max(st.bestFlip, 1 + Math.floor(i / 12));
    st.distance += 2 * (buildTerrain(l).endX - l.start.x);
    if (i >= 23) Object.assign(s.minigames, { longjump: { best: 85 }, stunt: { best: 1600 }, coinrush: { bestCoins: 105, bestDistance: 0 } });
    if (i % 2 === 0) metaCoins += claimLogin(s, day++).reward;
    if (i % 8 === 7) addTickets(s, 2);                 // a finished world, and a medal now and then
    if (i % 6 === 5) addTickets(s, 1);
    while (spinsLeft(s, day)) spin(s, day, luck);
    check();

    sinceBuy++;
    const pick = () => {
      if (!collector) return nextGoal(s);
      const car = nextCar(s);
      if (car && car.have >= car.price) return { car: CAR_LIST.find(c => c.name === car.label).id, price: car.price, short: 0 };
      const g = nextGoal(s);
      return g?.levelId || g?.world || (g?.stat && upgradeLevel(s, g.car, g.stat) < 2) ? g : null;
    };
    for (let g = pick(); g && g.short === 0; g = pick()) {
      assert.ok((g.stat ? buyUpgrade(s, g.car, g.stat) : buyCar(s, g.car)).ok);
      if (!g.stat && g.price > 0) s.cars.selected = g.car; // the free secret car is not "bought"
      sinceBuy = 0;
      check();
    }
    const g = nextGoal(s);
    if (g) out.drySpell = Math.max(out.drySpell, sinceBuy);
    if (g?.stat && i < LEVEL_LIST.length - 1) out.worstUpgrade = Math.max(out.worstUpgrade, g.short); // after the last level no income follows
    if (i % 8 === 7) out.carsAtWorldEnd.push(paidCars());
  });
  out.metaShare = metaCoins / s.stats.coinsEarned;
  out.earned = s.stats.coinsEarned;
  return out;
}

const sim = simulate(), col = simulate(true);
const colNote = `collector: paid cars per world end ${col.carsAtWorldEnd}; meta ${(col.metaShare * 100).toFixed(1)} % of ${col.earned}`;
const note = `upgrader: upgrade short ≤ ${sim.worstUpgrade} (${(sim.worstUpgrade / sim.avg).toFixed(1)} levels); longest stretch without a purchase ${sim.drySpell} levels; meta ${(sim.metaShare * 100).toFixed(1)} % of ${sim.earned}; paid cars per world end ${sim.carsAtWorldEnd}`;

test('balance: the next upgrade is never more than 2 levels of income away', () => {
  assert.ok(sim.worstUpgrade <= 2 * sim.avg, note);
});

test('balance: never more than 8 levels (one world) without something new to buy', () => {
  assert.ok(sim.drySpell <= 8, note);
});

test('balance: achievements and login gifts are at most 30 % of all coins', () => {
  assert.ok(sim.metaShare <= 0.3, note);
  assert.ok(col.metaShare <= 0.3, colNote);
});

test('balance: the upgrader still gets the jeep in world 3 and 2 paid cars by world 6', () => {
  assert.ok(sim.carsAtWorldEnd[2] >= 1 && sim.carsAtWorldEnd[5] >= 2, note);
});

test('balance: the collector has the jeep after world 1 and 4 paid cars by world 6', () => {
  assert.ok(col.carsAtWorldEnd[0] >= 1 && col.carsAtWorldEnd[5] >= 4, colNote);
});

test('balance: both players can afford every gate before they reach it', () => {
  assert.deepEqual(sim.blocked, [], note);
  assert.deepEqual(col.blocked, [], colNote);
});

test('balance: report', () => { console.log(`    ${note}\n    ${colNote}`); });

test('nextGoal: when only power keeps the next world closed, it names the cheapest way there', () => {
  const s = defaultSave();
  for (const l of LEVEL_LIST.filter(l => l.id[0] === '1')) s.levels[l.id] = { stars: 1, bestTime: 50, bestCoins: 0 };
  const g = nextGoal(s);
  assert.deepEqual([g.world, g.car, g.price], [2, 'kitrinaki', 40]);
  assert.match(g.label, /Έρημος/);
});
