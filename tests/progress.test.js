import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSave } from '../src/core/save.js';
import { CARS } from '../src/cars/specs.js';
import { carPower } from '../src/cars/upgrades.js';
import { recordResult, isUnlocked, worldStars, worldOpen, worldLevels, powerBlock, WORLD_POWER } from '../src/game/progress.js';

const fin = (o = {}) => ({ finished: true, collected: 5, total: 8, bonus: 3, time: 40, targetTime: 50, stars: 2, ...o });
const LIST = [{ id: '1-1' }, { id: '1-2' }, { id: '2-1' }, { id: '2-2' }, { id: '3-1' }];
// world 4 has no levels yet

test('first finish earns coins + bonus + 10 per star', () => {
  const s = defaultSave();
  const r = recordResult(s, '1-1', fin());
  assert.deepEqual(r, { earned: 5 + 3 + 20, newStars: 2, newBestTime: true, worldDone: false });
  assert.equal(s.coins, 28);
  assert.deepEqual(s.levels['1-1'], { stars: 2, bestTime: 40, bestCoins: 5 });
  assert.equal(s.stats.coinsEarned, 28);
  assert.equal(s.stats.finishes, 1);
});

test('replay pays stars only for the new ones and keeps bests', () => {
  const s = defaultSave();
  recordResult(s, '1-1', fin());
  const r = recordResult(s, '1-1', fin({ stars: 3, time: 45, collected: 4 }));
  assert.deepEqual(r, { earned: 4 + 3 + 10, newStars: 1, newBestTime: false, worldDone: false });
  assert.deepEqual(s.levels['1-1'], { stars: 3, bestTime: 40, bestCoins: 5 });
  const r2 = recordResult(s, '1-1', fin({ stars: 1, time: 38, collected: 0, bonus: 0 }));
  assert.deepEqual(r2, { earned: 0, newStars: 0, newBestTime: true, worldDone: false });
  assert.equal(s.levels['1-1'].stars, 3);
  assert.equal(s.levels['1-1'].bestTime, 38);
});

test('a lost run earns nothing', () => {
  const s = defaultSave();
  const r = recordResult(s, '1-1', { finished: false, collected: 6, total: 8, bonus: 9, time: 12, targetTime: 50, stars: 0 });
  assert.deepEqual(r, { earned: 0, newStars: 0, newBestTime: false });
  assert.equal(s.coins, 0);
  assert.equal(s.levels['1-1'], undefined);
  assert.equal(s.stats.explosions, 1);
});

test('unlock chain inside and across worlds', () => {
  const s = defaultSave();
  assert.ok(isUnlocked(s, '1-1', LIST));
  assert.ok(!isUnlocked(s, '1-2', LIST));
  assert.ok(!isUnlocked(s, '2-1', LIST));
  s.levels['1-1'] = { stars: 1 };
  assert.ok(isUnlocked(s, '1-2', LIST));
  assert.ok(!isUnlocked(s, '2-1', LIST));
  s.levels['1-2'] = { stars: 3 };
  assert.ok(!isUnlocked(s, '2-1', LIST), 'world 2 also wants a better car');
  assert.deepEqual(powerBlock(s, LIST), { world: 2, need: WORLD_POWER[2], have: 10 });
  s.upgrades['kitrinaki.engine'] = 2;
  assert.equal(powerBlock(s, LIST), null);
  assert.ok(isUnlocked(s, '2-1', LIST));
  assert.ok(!isUnlocked(s, '2-2', LIST));
  assert.ok(!isUnlocked(s, '9-9', LIST));
});

test('worlds without levels are never open', () => {
  const s = defaultSave();
  for (const id of ['1-1', '1-2', '2-1', '2-2', '3-1']) s.levels[id] = { stars: 1 };
  assert.ok(worldOpen(s, 3, LIST));
  assert.ok(!worldOpen(s, 4, LIST));
  assert.ok(!worldOpen(s, 5, LIST));
});

test('worldStars counts got/max', () => {
  const s = defaultSave();
  s.levels['1-1'] = { stars: 3 };
  s.levels['1-2'] = { stars: 1 };
  assert.deepEqual(worldStars(s, 1, LIST), { got: 4, max: 6 });
  assert.deepEqual(worldStars(s, 4, LIST), { got: 0, max: 0 });
});

test('worlds ask for more and more power: a dear car has it from new, the Κιτρινάκι with upgrades', () => {
  const power = [1, 2, 3, 4, 5, 6].map(w => WORLD_POWER[w]);
  for (let i = 1; i < 6; i++) assert.ok(power[i] > power[i - 1]);
  const maxed = carPower(CARS.kitrinaki, { engine: 5, grip: 5, suspension: 5, air: 5, magnet: 0 });
  assert.ok(maxed >= WORLD_POWER[6], 'a maxed Κιτρινάκι opens every world');
  assert.ok(CARS.selinakatos.power >= WORLD_POWER[6] && CARS.kitrinaki.power < WORLD_POWER[2]);
  const s = defaultSave();
  s.levels = Object.fromEntries([1, 2, 3, 4, 5].flatMap(w => worldLevels(w)).map(l => [l.id, { stars: 1 }]));
  assert.ok(!worldOpen(s, 6));
  s.cars.owned.push('selinakatos');
  assert.ok(worldOpen(s, 6), 'any car in the garage counts');
});

test('a world played before power counted stays open', () => {
  const s = defaultSave();
  s.levels['3-1'] = { stars: 1 };
  assert.ok(isUnlocked(s, '3-1') && worldOpen(s, 3) && !worldOpen(s, 4));
});

test('the last level of a world wins two spins of the wheel, once', () => {
  const s = defaultSave();
  for (const l of worldLevels(1).slice(0, 7)) s.levels[l.id] = { stars: 1, bestTime: 50, bestCoins: 0 };
  assert.equal(recordResult(s, '1-8', fin()).worldDone, true);
  assert.equal(recordResult(s, '1-8', fin()).worldDone, false);
  assert.equal(s.meta.wheel.tickets, 2);
});
