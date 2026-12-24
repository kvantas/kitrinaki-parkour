// Restarting from a flag means starting from a standstill there: there must be room to gather speed
// for whatever comes next without backing up first (the bot never reverses).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run, STEP } from '../src/game/run.js';
import { botInput } from '../src/game/bot.js';
import { LEVEL_LIST } from '../src/levels/index.js';
import { worldOf } from '../src/game/progress.js';
import { botCar } from '../tools/checkworld.mjs';
import { levelNeeds } from '../src/game/needs.js';

const AHEAD = 100;   // m past the flag, further than any single obstacle
const LIMIT = 40;    // s

for (const lvl of LEVEL_LIST) {
  for (const x of lvl.checkpoints) {
    test(`level ${lvl.id}: the car can drive on from the flag at x=${x.toFixed(1)}`, () => {
      const run = new Run(lvl, botCar(worldOf(lvl.id), levelNeeds(lvl)), { startX: x });
      assert.ok(Number.isFinite(run.car.chassis.y), 'the flag stands over a pit');
      const goal = Math.min(run.finishX, x + AHEAD);
      while (run.state === 'playing' && run.time < LIMIT && run.car.chassis.x < goal) {
        const i = botInput(run);
        run.setInput(i.gas, i.brake);
        run.fixedUpdate(STEP);
      }
      assert.ok(run.car.chassis.x >= goal, `${run.state} at x=${run.car.chassis.x.toFixed(1)} after ${run.time.toFixed(1)} s`);
    });
  }
}
