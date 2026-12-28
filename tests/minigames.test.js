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
import { CoinRush, COMBO_STEP, COMBO_TIME, MAX_COMBO } from '../src/minigames/coinrush.js';
import { LavaChase } from '../src/minigames/lava.js';
import { Bowling } from '../src/minigames/bowling.js';
import { MEDALS, MEDAL_PAY, withMedals } from '../src/minigames/medals.js';
import { applyUpgrades, carPower } from '../src/cars/upgrades.js';
import { Stunt, flipPoints, TIME_LIMIT, MAX_TIME, MAX_COMBO as MAX_STUNT, STUNT_TRACK } from '../src/minigames/stunt.js';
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
  assert.ok(gaps.slice(1).every(g => g >= 110 && g <= 300), `can spacing ${gaps}`);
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

test('long jump: three jumps, the best counts; the distance is touchdown x − lip x plus tricks', () => {
  const mini = new LongJump(spec), first = {};
  while (!mini.done) {
    const i = botInput(mini.run);
    mini.step(i.gas, i.brake);
    if (mini.phase === 'landed' && !first.x) Object.assign(first, { x: mini.touchX });
  }
  assert.equal(mini.results.length, 3);
  assert.ok(mini.results[0] >= first.x - LIP_X - 0.1 && first.x > LIP_X + 20, `${mini.results}`);
  assert.equal(mini.best, Math.max(...mini.results));
  const save = defaultSave(), res = mini.finish(save);
  assert.equal(save.minigames.longjump.best, mini.best);
  assert.ok(res.record && res.earned >= Math.floor(mini.best / 2));
  mini.results = [10, 20, 5];
  assert.ok(!mini.finish(save).record);
});

test('long jump: a flip in the air is worth 15 m', () => {
  const mini = new LongJump(spec);
  while (mini.phase !== 'flight') { const i = botInput(mini.run); mini.step(i.gas, i.brake); }
  const before = mini.extra;
  const update = mini.run.fixedUpdate;
  mini.run.fixedUpdate = function (dt) { update.call(this, dt); this.events.push({ type: 'trick', kind: 'flip', n: -1, label: 'x' }); };
  mini.step(false, false);
  assert.equal(mini.extra - before, 15);
});

test('long jump: a car that never takes off or explodes scores nothing', () => {
  const idle = play(new LongJump(spec), { input: () => ({ gas: false, brake: false }), limit: 150 });
  assert.deepEqual(idle.results, [0, 0, 0]);
  assert.equal(idle.finish(defaultSave()).earned, 0);
});

// ---- coin rush ----

test('coin rush: the bot drives over 1 km with fuel cans, then runs dry or ends', () => {
  const mini = play(new CoinRush(spec, 1), { limit: 400 });
  assert.ok(mini.distance > 1000, `${mini.distance}`);
  assert.ok(mini.cans.filter(c => c.got).length >= 5);
  assert.ok(mini.score > mini.run.coinsCollected, 'coins in a row are worth more');
  const save = defaultSave(), res = mini.finish(save);
  assert.ok(res.earned >= Math.floor(mini.score / 25) && save.minigames.coinrush.best === mini.score);
});

test('coin rush: without cans the tank runs out in about 25 s, and the game ends', () => {
  const mini = new CoinRush(spec, 1);
  mini.cans.length = 0;
  let t = 0;
  while (!mini.done && t < 120) { const i = botInput(mini.run); mini.step(i.gas, i.brake); t += STEP; }
  assert.equal(mini.fuel, 0);
  assert.ok(t > 20 && t < 50, `${t}`);
});

test('coin rush: a combo raises what coins are worth, a pause ends it; a powerful car has a bigger tank', () => {
  const mini = new CoinRush(spec, 1);
  mini.count(COMBO_STEP);
  assert.equal(mini.combo, 2);
  const before = mini.score;
  mini.count(1);
  assert.equal(mini.score - before, 2);
  mini.count(1000);
  assert.equal(mini.combo, MAX_COMBO);
  for (let t = 0; t < COMBO_TIME + 0.1; t += STEP) mini.count(0);
  assert.equal(mini.combo, 1);
  assert.ok(new CoinRush(spec, 1, 28).tank > mini.tank);
});

// ---- lava ----

test('lava: it catches a car that stands still, and never falls far behind a fast one', () => {
  const idle = play(new LavaChase(spec, 3), { input: () => ({ gas: false, brake: false }), limit: 30 });
  assert.equal(idle.run.car.cause, 'lava');
  const mini = new LavaChase(spec, 3);
  let gap = 0;
  for (let t = 0; t < 30; t += STEP) { const i = botInput(mini.run); mini.step(i.gas, i.brake); gap = Math.max(gap, mini.gap); }
  assert.ok(gap <= 70.5, `${gap}`);
});

// ---- bowling ----

test('bowling: the pins stand still until they are hit; three lanes; a strike is worth three more', () => {
  const mini = new Bowling(spec);
  for (let lane = 0; lane < 3; lane++) {
    mini.setUp();
    for (let i = 0; i < 240; i++) mini.run.fixedUpdate(STEP);
    assert.equal(mini.down, 0, `lane ${lane + 1}`);
    mini.downs.push(10);
    if (lane < 2) mini.run = new Bowling(spec).run;
  }
  assert.equal(mini.score, 39);
  const save = defaultSave(), res = mini.finish(save);
  assert.equal(save.minigames.bowling.best, 39);
  assert.equal(res.medal, 3);
  const idle = play(new Bowling(spec), { input: () => ({ gas: false, brake: false }), limit: 100 });
  assert.deepEqual(idle.downs, [0, 0, 0]);
});

// ---- the better the car, the better the score ----

test('a better car gets further in every measured game: new Κιτρινάκι < fully upgraded < one of the best cars', () => {
  const max = { engine: 5, grip: 5, suspension: 5, air: 5, magnet: 5 }, best = CARS.teras;
  const cars = [[spec, spec.power], [applyUpgrades(spec, max), carPower(spec, max)], [best, best.power]];
  const jump = cars.map(([c]) => play(new LongJump(c)).best);
  const lava = cars.map(([c]) => [1, 2, 3].map(seed => play(new LavaChase(c, seed), { limit: 300 }).distance).reduce((a, b) => a + b) / 3);
  const pins = cars.map(([c, p]) => play(new Bowling(c, p)).score);
  for (const [name, r] of Object.entries({ jump, lava, pins })) assert.ok(r[1] > 1.3 * r[0] && r[2] > 1.3 * r[0], `${name}: ${r.map(Math.round)}`);
});

// ---- medals ----

test('medals: each pays once, with coins and a spin of the wheel; the next one is named', () => {
  const save = defaultSave(), [bronze, silver, gold] = MEDALS.lava;
  assert.deepEqual(withMedals(save, 'lava', bronze - 1, 5), { earned: 5, medal: 0, fresh: 0, next: bronze });
  assert.deepEqual(withMedals(save, 'lava', silver, 5), { earned: 5 + MEDAL_PAY[0] + MEDAL_PAY[1], medal: 2, fresh: 2, next: gold });
  assert.equal(save.meta.wheel.tickets, 2);
  assert.deepEqual(withMedals(save, 'lava', silver, 5), { earned: 5, medal: 2, fresh: 0, next: gold });
  assert.equal(withMedals(save, 'lava', gold, 0).next, null);
  assert.equal(save.meta.wheel.tickets, 3);
  assert.equal(save.coins, save.stats.coinsEarned);
  for (const list of Object.values(MEDALS)) assert.ok(list[0] < list[1] && list[1] < list[2]);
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

test('stunt: tricks in a row multiply, flips add time up to a limit, a crash ends the row', () => {
  const mini = new Stunt(spec), flip = { kind: 'flip', n: 1, label: 'x' };
  mini.award(flip); mini.award(flip);
  assert.equal(mini.score, 100 + 200);
  assert.equal(mini.limit, TIME_LIMIT + 4);
  for (let i = 0; i < 40; i++) mini.award(flip);
  assert.deepEqual([mini.combo, mini.limit], [MAX_STUNT, MAX_TIME]);
  mini.run.car.explode();
  mini.step(false, false);
  assert.equal(mini.combo, 0);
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
  assert.equal(mini.finish(save).earned, Math.floor(1230 / 60) + MEDAL_PAY[0]);
  assert.equal(save.minigames.stunt.best, 1230);
});

// ---- economy and save ----

test('economy: a very good run of each mini-game stays under 150 coins, medals aside', () => {
  const save = defaultSave();
  save.minigames.medals = Object.fromEntries(Object.keys(MEDALS).map(id => [id, 3]));
  const jump = new LongJump(spec), rush = new CoinRush(spec, 1), stunt = new Stunt(spec), lava = new LavaChase(spec, 1), pins = new Bowling(spec);
  jump.results = [160, 0, 0];
  rush.score = 3400;
  stunt.score = 8000;
  lava.startX = lava.run.car.chassis.x - 3500;
  pins.downs = [10, 10, 10];
  for (const mini of [jump, rush, stunt, lava, pins]) {
    const res = mini.finish(save);
    assert.ok(res.earned > 40 && res.earned < 150, `${mini.kind}: ${res.earned}`);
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
