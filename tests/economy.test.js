// The coin economy: what a player can buy, and when.
//
// Income model (world 1 levels measured with the bot; later worlds assumed similar,
// 8 levels per world, see PLAN.md):
//   first clear of a level = its coins + trick bonus + STAR_BONUS × 3
//   a replay               = 85% of its coins + trick bonus
// The bot earned 11–38 trick coins per level in world 1, so TRICKS = 25.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARS, CAR_LIST } from '../src/cars/specs.js';
import { upgradePrice, MAX_LEVEL, UPGRADES } from '../src/cars/upgrades.js';
import { STAR_BONUS, worldLevels } from '../src/game/progress.js';
import { resolveCoins, buildTerrain } from '../src/game/terrain.js';
import { defaultSave } from '../src/core/save.js';
import { buyCar, buyUpgrade, nextUpgradePrice } from '../src/game/shop.js';

const TRICKS = 25, LEVELS_PER_WORLD = 8;
const coins = worldLevels(1).map(l => resolveCoins(buildTerrain(l), l.coins).length);
const avgCoins = coins.reduce((a, b) => a + b) / coins.length;
const firstClear = avgCoins + TRICKS + 3 * STAR_BONUS;
const replay = 0.85 * avgCoins + TRICKS;
// Coins earned by finishing worlds 1..w once, replaying each level `replays` times.
const income = (w, replays = 1) => w * LEVELS_PER_WORLD * (firstClear + replays * replay);

const forSale = CAR_LIST.filter(c => c.price > 0).sort((a, b) => a.price - b.price);

test('the k-th car to buy is affordable around the end of world k, and not much sooner', () => {
  forSale.forEach((car, i) => {
    const w = i + 1;
    assert.ok(car.price <= income(w), `${car.id} ${car.price} > income through world ${w} (${income(w).toFixed(0)})`);
    assert.ok(car.price >= 0.4 * income(w), `${car.id} ${car.price} is trivial by world ${w}`);
  });
});

test('an upgrade level costs between a third of a run and about six runs', () => {
  for (const car of CAR_LIST) {
    assert.ok(upgradePrice(car, 1) >= 0.35 * firstClear, `${car.id} level 1 is too cheap`);
    assert.ok(upgradePrice(car, MAX_LEVEL) <= 6 * firstClear, `${car.id} level ${MAX_LEVEL} is too dear`);
  }
});

test('something is always close to buy: after level 1-1 the first upgrade is affordable', () => {
  assert.ok(upgradePrice(CARS.kitrinaki, 1) <= coins[0] + TRICKS + 3 * STAR_BONUS);
});

test('maxing the starter car takes worlds 1–2, replaying each level about twice', () => {
  const all = UPGRADES.length * Array.from({ length: MAX_LEVEL }, (_, l) => upgradePrice(CARS.kitrinaki, l + 1)).reduce((a, b) => a + b);
  assert.ok(all <= income(2, 2), `starter max-out ${all} > ${income(2, 2).toFixed(0)}`);
  assert.ok(all >= income(1, 0), 'and it is not done in world 1 alone');
});

test('shop: buying spends coins and stops at the limits', () => {
  const save = defaultSave();
  save.coins = 700;
  assert.deepEqual(buyCar(save, 'mini'), { ok: false, reason: 'coins' });
  assert.deepEqual(buyCar(save, 'tzip'), { ok: true });
  assert.equal(save.coins, 100);
  assert.deepEqual(buyCar(save, 'tzip'), { ok: false, reason: 'owned' });
  assert.deepEqual(buyCar(save, 'baniera'), { ok: false, reason: 'locked' });
  save.stats.flips = 50;
  assert.deepEqual(buyCar(save, 'baniera'), { ok: true });

  save.coins = 1e6;
  for (let l = 0; l < MAX_LEVEL; l++) assert.equal(buyUpgrade(save, 'tzip', 'engine').ok, true);
  assert.deepEqual(buyUpgrade(save, 'tzip', 'engine'), { ok: false, reason: 'max' });
  assert.equal(nextUpgradePrice(save, 'tzip', 'engine'), null);
  assert.deepEqual(buyUpgrade(save, 'mini', 'engine'), { ok: false, reason: 'not-owned' });
});
