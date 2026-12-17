import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSave } from '../src/core/save.js';
import { recordResult, isUnlocked, worldStars, worldOpen } from '../src/game/progress.js';

const fin = (o = {}) => ({ finished: true, collected: 5, total: 8, bonus: 3, time: 40, targetTime: 50, stars: 2, ...o });
const LIST = [{ id: '1-1' }, { id: '1-2' }, { id: '2-1' }, { id: '2-2' }, { id: '3-1' }];
// world 4 has no levels yet

test('first finish earns coins + bonus + 10 per star', () => {
  const s = defaultSave();
  const r = recordResult(s, '1-1', fin());
  assert.deepEqual(r, { earned: 5 + 3 + 20, newStars: 2, newBestTime: true });
  assert.equal(s.coins, 28);
  assert.deepEqual(s.levels['1-1'], { stars: 2, bestTime: 40, bestCoins: 5 });
  assert.equal(s.stats.coinsEarned, 28);
  assert.equal(s.stats.finishes, 1);
});

test('replay pays stars only for the new ones and keeps bests', () => {
  const s = defaultSave();
  recordResult(s, '1-1', fin());
  const r = recordResult(s, '1-1', fin({ stars: 3, time: 45, collected: 4 }));
  assert.deepEqual(r, { earned: 4 + 3 + 10, newStars: 1, newBestTime: false });
  assert.deepEqual(s.levels['1-1'], { stars: 3, bestTime: 40, bestCoins: 5 });
  const r2 = recordResult(s, '1-1', fin({ stars: 1, time: 38, collected: 0, bonus: 0 }));
  assert.deepEqual(r2, { earned: 0, newStars: 0, newBestTime: true });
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
