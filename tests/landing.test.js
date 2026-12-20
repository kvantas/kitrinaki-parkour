// Hard landings: a car explodes when it lands faster than its maxLanding; suspension raises it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Run, STEP } from '../src/game/run.js';
import { CARS, LANDING } from '../src/cars/specs.js';
import { applyUpgrades } from '../src/cars/upgrades.js';
import { FLAT, drive } from '../tools/cars.mjs';
import { gateAdvice, landingAdvice, levelNeeds } from '../src/game/needs.js';
import { defaultSave } from '../src/core/save.js';
import { dropGate, DROPS } from '../src/levels/gates.js';

// Drops the car from h metres above its resting height onto flat ground → { state, speed }.
function drop(spec, h) {
  const run = new Run(FLAT, spec);
  for (const b of run.car.bodies) b.y += h;
  drive(run, { gas: false, brake: false }, () => false, 4);
  return { state: run.state, cause: run.car.cause, speed: run.car.hardest };
}

const fall = v => v * v / (2 * 9.81); // height that lands at v m/s

test('landing: a fall just under the limit is survived, just over it explodes the car', () => {
  const under = drop(CARS.kitrinaki, fall(LANDING.base - 0.5));
  assert.equal(under.state, 'playing');
  assert.ok(Math.abs(under.speed - (LANDING.base - 0.5)) < 0.4, `landed at ${under.speed}`);
  const over = drop(CARS.kitrinaki, fall(LANDING.base + 0.5));
  assert.notEqual(over.state, 'playing');
  assert.equal(over.cause, 'landing');
});

test('landing: each suspension level adds LANDING.perLevel', () => {
  for (let s = 0; s <= 5; s++) assert.equal(applyUpgrades(CARS.kitrinaki, { suspension: s }).maxLanding, LANDING.base + LANDING.perLevel * s);
  assert.equal(applyUpgrades(CARS.teras, { suspension: 2 }).maxLanding, CARS.teras.maxLanding + 2 * LANDING.perLevel);
  assert.equal(drop(applyUpgrades(CARS.kitrinaki, { suspension: 2 }), fall(LANDING.base + 2)).state, 'playing');
});

test('landing: a hard landing the car survives does not bounce it over', () => {
  for (const air of [0, 5]) {
    const r = drop(applyUpgrades(CARS.kitrinaki, { suspension: 5, air }), fall(LANDING.base + 7));
    assert.equal(r.state, 'playing', `air ${air}: ${r.cause}`);
  }
});

test('drop gates: built like the other gates, hints name the suspension', () => {
  const g = dropGate(2), objs = g.objects(100), gate = objs.find(o => o.type === 'gate');
  assert.equal(gate.need, 'suspension');
  assert.equal(gate.kind, 'drop');
  assert.equal(g.height, DROPS.heights[2]);
  assert.deepEqual(levelNeeds({ objects: objs }), { suspension: 2 });
  const s = defaultSave();
  assert.match(gateAdvice({ need: 'suspension', level: 2, kind: 'drop' }, s, 'kitrinaki').text, /σκληρή προσγείωση.*Ανάρτηση 2/i);
  assert.equal(landingAdvice('landing').garage, true);
  assert.equal(landingAdvice('crash'), null);
});
