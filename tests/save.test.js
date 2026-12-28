import test from 'node:test';
import assert from 'node:assert/strict';
import { load, save, defaultSave, migrate, resetSave, KEY, BACKUP_KEY, VERSION } from '../src/core/save.js';

const memory = (init = {}) => {
  const m = { ...init };
  return { data: m, getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } };
};

test('empty storage gives defaults', () => {
  assert.deepEqual(load(memory()), defaultSave());
});

test('save then load round-trips', () => {
  const st = memory(), d = defaultSave();
  d.coins = 42;
  d.levels['1-1'] = { stars: 2, bestTime: 31.5, bestCoins: 7 };
  assert.ok(save(d, st));
  assert.deepEqual(load(st), d);
});

test('missing or full storage never throws', () => {
  assert.deepEqual(load(null), defaultSave());
  assert.equal(save(defaultSave(), null), false);
  const full = { getItem() { throw new Error('x'); }, setItem() { throw new Error('full'); } };
  assert.deepEqual(load(full), defaultSave());
  assert.equal(save(defaultSave(), full), false);
});

test('corrupt JSON gives defaults and keeps a backup', () => {
  const st = memory({ [KEY]: '{oops' });
  assert.deepEqual(load(st), defaultSave());
  assert.equal(st.data[BACKUP_KEY], '{oops');
});

test('invalid fields are repaired, valid ones kept', () => {
  const st = memory({ [KEY]: JSON.stringify({
    version: 1, coins: -5, levels: { '1-1': { stars: 9, bestTime: 'x', bestCoins: 3 }, '1-2': 7 },
    cars: { owned: ['x', 5], selected: 'nope' }, settings: { muted: 'yes', master: 3, music: 0.2 },
    stats: { runs: 4, flips: 'a' },
  }) });
  const d = load(st);
  assert.equal(d.coins, 0);
  assert.deepEqual(d.levels, { '1-1': { stars: 3, bestTime: null, bestCoins: 3 } });
  assert.deepEqual(d.cars, { owned: ['kitrinaki', 'x'], selected: 'kitrinaki' });
  assert.deepEqual(d.settings, { muted: false, master: 1, music: 0.2, sfx: 0.9, lang: 'en' });
  assert.equal(d.stats.runs, 4);
  assert.equal(d.stats.flips, 0);
});

test('migration chain runs step by step', () => {
  const migrations = { 0: d => ({ ...d, coins: d.gold }), 1: d => ({ ...d, extra: true }) };
  assert.deepEqual(migrate({ gold: 5 }, migrations, 2), { gold: 5, coins: 5, extra: true, version: 2 });
  assert.equal(migrate({ version: 3 }, migrations, 2), null); // from the future
  assert.equal(migrate({ version: 0 }, {}, 1), null);         // missing step
});

test('an unversioned (v0) save loads through the real chain', () => {
  const d = load(memory({ [KEY]: JSON.stringify({ coins: 12 }) }));
  assert.equal(d.coins, 12);
  assert.equal(d.version, VERSION);
});

test('old audio settings are imported once, when there is no save', () => {
  const old = JSON.stringify({ muted: true, master: 0.3 });
  const st = memory({ 'kitrinaki.audio': old });
  assert.deepEqual(load(st).settings, { muted: true, master: 0.3, music: 0.6, sfx: 0.9, lang: 'en' });
  save(defaultSave(), st);
  assert.equal(load(st).settings.muted, false);
});

test('resetSave wipes progress but keeps the sound settings', () => {
  const d = defaultSave(), s = d.settings;
  d.coins = 9;
  s.muted = true;
  resetSave(d);
  assert.equal(d.coins, 0);
  assert.equal(d.settings, s);
  assert.equal(s.muted, true);
});

test('v1 and v2 saves migrate to the current version with default meta and new stats', () => {
  for (const version of [1, 2]) {
    const d = load(memory({ [KEY]: JSON.stringify({ version, coins: 9, stats: { runs: 3, flips: 7 } }) }));
    assert.equal(d.version, VERSION);
    assert.equal(d.coins, 9);
    assert.deepEqual(d.meta, defaultSave().meta);
    assert.deepEqual([d.stats.runs, d.stats.flips, d.stats.perfects, d.stats.bestFlip, d.stats.frontFlips, d.stats.dailies, d.stats.minis], [3, 7, 0, 0, 0, 0, 0]);
  }
});

test('broken meta is repaired: ints clamped, ids deduped, best never below streak', () => {
  const d = load(memory({ [KEY]: JSON.stringify({
    version: 3, meta: { login: { last: -4, streak: 5.7, best: 2 }, achievements: ['a', 'a', 7, 'b'] },
  }) }));
  assert.deepEqual(d.meta, { ...defaultSave().meta, login: { last: 0, streak: 5, best: 5 }, achievements: ['a', 'b'] });
  assert.deepEqual(load(memory({ [KEY]: JSON.stringify({ version: 3, meta: 'x' }) })).meta, defaultSave().meta);
});

test('v3 saves migrate to v4 without a level code; a bad code field is dropped', () => {
  const d = load(memory({ [KEY]: JSON.stringify({ version: 3, coins: 5 }) }));
  assert.equal(d.version, VERSION);
  assert.equal(d.codeUnlock, null);
  assert.equal(load(memory({ [KEY]: JSON.stringify({ version: 4, codeUnlock: 12 }) })).codeUnlock, null);
  assert.equal(load(memory({ [KEY]: JSON.stringify({ version: 4, codeUnlock: '2-3' }) })).codeUnlock, '2-3');
});

test('v4 saves migrate to v5: old ghosts go (every car drives differently now), the rest stays', () => {
  const ghost = { time: 30, car: 'kitrinaki', up: {}, inputs: [[0, 1, 0]] };
  const d = load(memory({ [KEY]: JSON.stringify({ version: 4, coins: 7, minigames: { longjump: { best: 33 }, ghosts: { '1-1': ghost } } }) }));
  assert.deepEqual(d.minigames.ghosts, {});
  assert.deepEqual([d.coins, d.minigames.longjump.best, d.meta.wheel.tickets], [7, 33, 0]);
  assert.ok(load(memory({ [KEY]: JSON.stringify({ version: VERSION, minigames: { ghosts: { '1-1': ghost } } }) })).minigames.ghosts['1-1'], 'new ones are kept');
});

test('broken wheel, mission and medal data is repaired', () => {
  const d = load(memory({ [KEY]: JSON.stringify({ version: VERSION, meta: { wheel: { last: 'x', tickets: 2.5 }, missions: { next: 4, active: [{ i: 1, from: 3 }, { i: -1, from: 0 }, 7] } }, minigames: { medals: { lava: 9, stunt: 'x', bowling: 2 } } }) }));
  assert.deepEqual(d.meta.wheel, { last: 0, tickets: 2 });
  assert.deepEqual(d.meta.missions, { next: 4, active: [{ i: 1, from: 3 }] });
  assert.deepEqual(d.minigames.medals, { lava: 3, bowling: 2 });
});
