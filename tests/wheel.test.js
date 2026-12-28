// The lucky wheel and the missions that win spins of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SLICES, spin, spinsLeft, addTickets } from '../src/game/wheel.js';
import { MISSIONS, missionList, checkMissions } from '../src/game/missions.js';
import { defaultSave, normalize } from '../src/core/save.js';
import { mulberry32 } from '../src/core/rng.js';

const DAY = 20261228;

test('wheel: one free spin a day, then tickets, then nothing', () => {
  const s = defaultSave();
  assert.equal(spinsLeft(s, DAY), 1);
  const first = spin(s, DAY, () => 0);
  assert.deepEqual(first, { index: 0, coins: SLICES[0].coins });
  assert.deepEqual([s.coins, s.stats.coinsEarned, s.stats.spins], [first.coins, first.coins, 1]);
  assert.equal(spin(s, DAY, () => 0), null);
  addTickets(s, 2);
  assert.equal(spinsLeft(s, DAY), 2);
  assert.ok(spin(s, DAY, () => 0.5) && spin(s, DAY, () => 0.999));
  assert.equal(spin(s, DAY, () => 0), null);
  assert.equal(spinsLeft(s, DAY + 1), 1, 'free again tomorrow');
  assert.equal(spin(s, DAY - 1, () => 0), null, 'a clock that went back wins nothing');
});

test('wheel: every slice pays coins and comes up as often as its weight says', () => {
  const s = defaultSave(), rng = mulberry32(5), n = 20000, hits = SLICES.map(() => 0), all = SLICES.reduce((a, p) => a + p.weight, 0);
  s.meta.wheel.tickets = n;
  for (let i = 0; i < n; i++) hits[spin(s, 0, rng).index]++;
  SLICES.forEach((p, i) => assert.ok(p.coins > 0 && Math.abs(hits[i] / n - p.weight / all) < 0.015, `${p.coins}: ${hits[i]}`));
  assert.ok(s.coins / n > 55 && s.coins / n < 95, `${s.coins / n} coins a spin`);
});

test('missions: three at a time, counted from when they start; a finished one pays coins and a spin', () => {
  const s = defaultSave();
  s.stats.finishes = 40;                                     // from before: does not count
  assert.deepEqual(missionList(s).map(m => m.have), [0, 0, 0]);
  s.stats.finishes += 2;
  assert.deepEqual(checkMissions(s), []);
  s.stats.finishes++;
  assert.equal(checkMissions(s).length, 1);
  assert.deepEqual([s.coins, s.meta.wheel.tickets], [25, 1]);
  assert.equal(missionList(s).length, 3);
  assert.deepEqual(checkMissions(s), [], 'paid once');
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(s))).meta, s.meta, 'kept in the save');
});

test('missions: they never run out, and every round asks for more', () => {
  const s = defaultSave(), goals = {};
  for (let i = 0; i < 60; i++) {
    for (const k of new Set(MISSIONS.map(m => m.stat))) s.stats[k] += 100000;
    for (const a of s.meta.missions.active) (goals[a.i % MISSIONS.length] ??= []).push(missionList(s)[s.meta.missions.active.indexOf(a)].goal);
    checkMissions(s);
    assert.equal(missionList(s).length, 3);
  }
  for (const list of Object.values(goals)) for (let i = 1; i < list.length; i++) assert.ok(list[i] > list[i - 1]);
});
