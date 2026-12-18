import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run, STEP } from '../src/game/run.js';
import { botInput } from '../src/game/bot.js';
import { generateTrack } from '../src/game/generator.js';
import { buildTerrain, surfaceAt } from '../src/game/terrain.js';
import { mulberry32 } from '../src/core/rng.js';
import { CARS } from '../src/cars/specs.js';
import { LEVELS } from '../src/levels/index.js';
import { defaultSave, normalize, migrate, load, save as store, VERSION } from '../src/core/save.js';
import { Recorder, Replay, offerGhost, GhostRace } from '../src/minigames/ghost.js';
import { LongJump, LIP_X } from '../src/minigames/longjump.js';
import { CoinRush } from '../src/minigames/coinrush.js';
import { Stunt, flipPoints, TIME_LIMIT, STUNT_TRACK } from '../src/minigames/stunt.js';
import { Daily, dailyChallenge, dateSeed, goalMet, DAILY_REWARD } from '../src/minigames/daily.js';
import { carSpecFor } from '../src/game/shop.js';

const spec = CARS.kitrinaki;

// Runs a mini-game with the bot (or fixed input) until it is done or `limit` s pass.
function play(mini, { input = () => botInput(mini.run), limit = 120 } = {}) {
  for (let t = 0; t < limit && !mini.done; t += STEP) {
    const i = input(mini);
    mini.step(i.gas, i.brake);
  }
  return mini;
}

// ---- generator ----

test('rng: the same seed gives the same numbers', () => {
  const a = mulberry32(7), b = mulberry32(7), c = mulberry32(8);
  const xs = Array.from({ length: 5 }, a);
  assert.deepEqual(xs, Array.from({ length: 5 }, b));
  assert.notDeepEqual(xs, Array.from({ length: 5 }, c));
  assert.ok(xs.every(v => v >= 0 && v < 1));
});

test('generator: same seed → identical track, different seeds differ', () => {
  for (const preset of ['rush', 'challenge']) {
    assert.deepEqual(generateTrack(123, preset), generateTrack(123, preset));
    assert.notDeepEqual(generateTrack(123, preset).pieces, generateTrack(124, preset).pieces);
  }
});

test('generator: tracks build, coins hover 0.3–8 m above the ground, cans sit in the rush track only', () => {
  for (const [seed, preset] of [[1, 'rush'], [20261218, 'challenge'], [20270101, 'challenge']]) {
    const def = generateTrack(seed, preset);
    const run = new Run(def, spec);
    assert.ok(run.terrain.endX >= (preset === 'rush' ? 4000 : 800));
    assert.ok(run.coins.length > 100);
    for (const c of run.coins) {
      const h = c.y - surfaceAt(run.terrain, c.x);
      assert.ok(h >= 0.3 && h <= 8, `${preset} coin at ${c.x} is ${h} m up`);
    }
    assert.equal(def.fuel.length > 0, preset === 'rush');
  }
  const gaps = generateTrack(5, 'rush').fuel.map((x, i, a) => x - (a[i - 1] ?? 0));
  assert.ok(gaps.slice(1).every(g => g >= 110 && g <= 230), `can spacing ${gaps}`);
  assert.ok(buildTerrain(generateTrack(5, 'rush')).polylines.length > 1);
});

test('daily challenge: the bot finishes the track on 30 consecutive dates', () => {
  for (let day = 0; day < 30; day++) {
    const seed = dateSeed(new Date(2026, 11, 18 + day));
    const mini = play(new Daily(spec, seed), { limit: 150 });
    assert.equal(mini.run.state, 'finished', `${seed}: ${mini.run.state} at x=${mini.run.car.chassis.x.toFixed(0)}`);
  }
});

test('daily challenge: same date → same level and goal; different dates differ', () => {
  const a = dailyChallenge(20261218), b = dailyChallenge(20261218), c = dailyChallenge(20261219);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.track.pieces, c.track.pieces);
  assert.equal(dateSeed(new Date(2026, 11, 18, 23, 59)), 20261218);
  const types = new Set(Array.from({ length: 40 }, (_, i) => dailyChallenge(20261201 + i).goal.type));
  assert.ok(types.size >= 3, 'all goal types appear');
});

test('daily challenge: the goal pays 100 once per day', () => {
  const save = defaultSave();
  const win = (seed, goalValue = 1) => {
    const mini = new Daily(spec, seed);
    mini.goal = { type: 'coins', value: goalValue, text: 'x' };
    mini.run.state = 'finished';
    mini.run.coins[0].got = true;
    return mini.finish(save);
  };
  assert.equal(win(20261218).earned, DAILY_REWARD);
  assert.equal(win(20261218).earned, 0);
  assert.equal(save.coins, DAILY_REWARD);
  assert.equal(save.stats.coinsEarned, DAILY_REWARD);
  assert.equal(win(20261219).earned, DAILY_REWARD);
  const missed = new Daily(spec, 20261220);
  missed.goal = { type: 'coins', value: 9999, text: 'x' };
  missed.run.state = 'finished';
  assert.equal(missed.finish(save).earned, 0);
  assert.equal(save.minigames.daily.lastDone, 20261219);
  assert.ok(!goalMet({ type: 'time', value: 80 }, { finished: false, time: 10 }));
});

// ---- ghost ----

test('ghost: run-length inputs round-trip', () => {
  const rng = mulberry32(3);
  const inputs = [];
  while (inputs.length < 2000) {
    const run = Math.ceil(rng() * 60), pressed = [[true, false], [false, true], [false, false]][Math.floor(rng() * 3)];
    for (let i = 0; i < run; i++) inputs.push(pressed);
  }
  const rec = new Recorder();
  for (const [g, b] of inputs) rec.add(g, b);
  assert.ok(rec.changes.length < inputs.length / 3, 'it is compressed');
  const replay = new Replay(rec.changes);
  inputs.forEach(([g, b], step) => {
    const i = replay.at(step);
    assert.deepEqual([i.gas, i.brake], [g, b], `step ${step}`);
  });
});

test('ghost: replaying recorded inputs in a fresh Run gives a bit-identical result', () => {
  const level = LEVELS['1-2'];
  const first = new Run(level, spec), rec = new Recorder();
  while (first.state === 'playing' && first.time < 90) {
    const i = botInput(first);
    rec.add(i.gas, i.brake);
    first.setInput(i.gas, i.brake);
    first.fixedUpdate(STEP);
  }
  assert.equal(first.state, 'finished');
  const second = new Run(level, spec), replay = new Replay(rec.changes);
  for (let step = 0; step < rec.steps; step++) {
    const i = replay.at(step);
    second.setInput(i.gas, i.brake);
    second.fixedUpdate(STEP);
  }
  const a = first.car.chassis, b = second.car.chassis;
  assert.equal(second.state, 'finished');
  assert.equal(second.time, first.time);
  assert.deepEqual([b.x, b.y, b.angle], [a.x, a.y, a.angle]);
});

test('ghost: offerGhost keeps the fastest run per level and at most 60 ghosts', () => {
  const save = defaultSave(), rec = new Recorder();
  rec.add(true, false);
  assert.ok(offerGhost(save, '1-1', rec, 40, 'kitrinaki'));
  assert.ok(!offerGhost(save, '1-1', rec, 41, 'kitrinaki'));
  assert.ok(offerGhost(save, '1-1', rec, 39, 'kitrinaki'));
  assert.equal(save.minigames.ghosts['1-1'].time, 39);
  for (let i = 0; i < 70; i++) offerGhost(save, `9-${i}`, rec, 30, 'kitrinaki');
  assert.equal(Object.keys(save.minigames.ghosts).length, 60);
  assert.ok(!('1-1' in save.minigames.ghosts), 'the oldest were dropped');
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(save))).minigames.ghosts, save.minigames.ghosts);
});

test('ghost race: the ghost retraces its run and the player is paid for beating it', () => {
  const save = defaultSave(), level = LEVELS['1-1'];
  const ghostRun = new Run(level, spec), rec = new Recorder();
  while (ghostRun.state === 'playing') {
    const i = botInput(ghostRun);
    rec.add(i.gas, i.brake);
    ghostRun.setInput(i.gas, i.brake);
    ghostRun.fixedUpdate(STEP);
  }
  offerGhost(save, '1-1', rec, ghostRun.time + 3.5, 'kitrinaki'); // a slower ghost than the bot
  save.minigames.ghosts['1-1'].inputs = rec.changes;
  const race = play(new GhostRace(carSpecFor(save), save, '1-1'));
  assert.equal(race.ghost.state, 'finished');
  assert.equal(race.ghost.time, ghostRun.time);
  assert.equal(race.run.state, 'finished');
  const res = race.finish(save);
  assert.equal(res.earned, 30 + 10 * 3);
  assert.ok(save.minigames.ghosts['1-1'].time < ghostRun.time + 3.5, 'the new run is the ghost now');
});

// ---- long jump ----

test('long jump: the bot jumps; the distance is touchdown x − lip x', () => {
  const mini = play(new LongJump(spec));
  assert.ok(mini.distance > 10, `${mini.distance}`);
  assert.equal(mini.distance, mini.touchX - LIP_X);
  assert.ok(mini.touchX > LIP_X);
  const save = defaultSave();
  const res = mini.finish(save);
  assert.equal(res.earned, Math.floor(mini.distance / 5) + 20);
  assert.equal(save.minigames.longjump.best, Math.round(mini.distance * 10) / 10);
  assert.equal(play(new LongJump(spec)).finish(save).earned, Math.floor(mini.distance / 5), 'no bonus without a new record');
});

test('long jump: a car that never takes off or explodes scores nothing', () => {
  const idle = play(new LongJump(spec), { input: () => ({ gas: false, brake: false }), limit: 60 });
  assert.equal(idle.distance, 0);
  assert.equal(idle.finish(defaultSave()).earned, 0);
  const boom = new LongJump(spec);
  boom.run.car.explode();
  play(boom);
  assert.equal(boom.finish(defaultSave()).earned, 0);
});

// ---- coin rush ----

test('coin rush: the bot drives over 1 km with fuel cans, then runs dry or ends', () => {
  const mini = play(new CoinRush(spec, 11), { limit: 400 });
  assert.ok(mini.distance > 1000, `${mini.distance}`);
  assert.ok(mini.cans.filter(c => c.got).length >= 5);
  assert.ok(mini.run.coinsCollected > 50);
  const save = defaultSave(), res = mini.finish(save);
  assert.equal(res.earned, Math.floor(mini.run.coinsCollected / 5));
  assert.ok(res.earned < 150);
});

test('coin rush: without cans the tank runs out in about 25 s, and the car coasts to a stop', () => {
  const mini = new CoinRush(spec, 11);
  mini.cans.length = 0;
  let t = 0;
  while (!mini.done && t < 120) { const i = botInput(mini.run); mini.step(i.gas, i.brake); t += STEP; }
  assert.ok(mini.fuel === 0 && mini.run.state === 'playing', 'a stop, not an explosion');
  assert.ok(t > 20 && t < 45, `${t}`);
});

// ---- stunt ----

test('stunt: flip points grow faster than the number of flips', () => {
  assert.deepEqual([1, 2, 3].map(flipPoints), [100, 300, 600]);
});

test('stunt: full gas down the ramp and off the spring makes a flip that scores', () => {
  const mini = new Stunt(spec);
  for (let t = 0; t < 10; t += STEP) mini.step(true, false);
  const flip = mini.run.events.find(e => e.kind === 'flip');
  assert.ok(flip, 'a flip happened');
  assert.ok(mini.score >= flipPoints(Math.abs(flip.n)), `score ${mini.score}`);
  assert.equal(mini.popups.length > 0, true);
});

test('stunt: an explosion respawns the car at the start; the game ends after 60 s', () => {
  const mini = new Stunt(spec);
  const first = mini.run;
  first.car.explode();
  for (let t = 0; t < 2; t += STEP) mini.step(false, false);
  assert.notEqual(mini.run, first);
  assert.ok(Math.abs(mini.run.car.chassis.x - (STUNT_TRACK.start.x + 4)) < 0.5);
  assert.ok(!mini.done);
  for (let t = 0; t < TIME_LIMIT; t += STEP) mini.step(false, false);
  assert.ok(mini.done);
  const save = defaultSave();
  mini.score = 1230;
  assert.equal(mini.finish(save).earned, 24);
  assert.equal(save.minigames.stunt.best, 1230);
});

// ---- economy and save ----

test('economy: a very good run of each mini-game stays under 150 coins', () => {
  const save = defaultSave();
  const jump = new LongJump(spec);
  jump.distance = 120;
  const rush = new CoinRush(spec, 1);
  rush.run.coins.forEach(c => { c.got = true; });
  const stunt = new Stunt(spec);
  stunt.score = 3000;
  for (const mini of [jump, rush, stunt]) {
    const res = mini.finish(save);
    assert.ok(res.earned > 0 && res.earned < 150, `${mini.kind}: ${res.earned}`);
  }
});

test('save: v1 saves migrate to the current version with empty mini-game data', () => {
  const v1 = { version: 1, coins: 70, levels: {}, cars: { owned: ['kitrinaki'], selected: 'kitrinaki' } };
  const d = migrate(v1);
  assert.equal(d.version, VERSION);
  assert.deepEqual(normalize(d).minigames, defaultSave().minigames);
  assert.equal(normalize(d).coins, 70);
  const storage = { data: JSON.stringify(v1), getItem() { return this.data; }, setItem(k, v) { this.data = v; } };
  assert.deepEqual(load(storage).minigames, defaultSave().minigames);
});

test('save: broken mini-game data is repaired, good data is kept', () => {
  const d = normalize({
    minigames: { longjump: { best: 'x' }, stunt: { best: 900.7 }, daily: { lastDone: 20261218 },
      ghosts: { '1-1': { time: 30, car: 'kitrinaki', up: { engine: 9 }, inputs: [[0, 1, 0], [50, 0, 0]] }, '1-2': { time: 30, car: 'x', up: {}, inputs: [[0, 2, 0]] }, '1-3': 5 } },
  });
  assert.equal(d.minigames.longjump.best, 0);
  assert.equal(d.minigames.stunt.best, 900);
  assert.equal(d.minigames.daily.lastDone, 20261218);
  assert.deepEqual(Object.keys(d.minigames.ghosts), ['1-1']);
  assert.equal(d.minigames.ghosts['1-1'].up.engine, 5);
  const storage = { getItem() { return null; }, setItem() {} };
  assert.ok(store(d, storage) !== undefined);
});
