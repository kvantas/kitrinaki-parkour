import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitScale, needsRotate, inside } from '../src/ui/layout.js';
import { Tutorial, hintText, wantsTutorial, HINT_TIME, HINTS } from '../src/game/tutorial.js';
import { Input } from '../src/core/input.js';

const S = { time: 0, x: 4, speed: 0, airborne: false, airTime: 0, tilt: 1, coins: 0 };

test('fitScale: integer when it fills enough, fractional otherwise', () => {
  assert.equal(fitScale(1920, 1080, 384, 216), 5);              // exact fit
  assert.equal(fitScale(844, 390, 384, 216), 390 / 216);        // phone: 1.8 → fractional, not 1
  assert.equal(fitScale(1000, 600, 384, 216), 1000 / 384);       // 2.6: 2 fills only 77 %, so fractional
  assert.equal(fitScale(800, 450, 384, 216), 2);                // 2.08 → 2
  assert.equal(fitScale(300, 200, 384, 216), 300 / 384);        // smaller than the canvas
  assert.equal(fitScale(0, 0, 384, 216), 1);
});

test('needsRotate / inside', () => {
  assert.ok(needsRotate(true, 400, 800));
  assert.ok(!needsRotate(true, 800, 400));
  assert.ok(!needsRotate(false, 400, 800)); // desktop: never
  const r = { left: 0, top: 0, right: 10, bottom: 10 };
  assert.ok(inside(r, 5, 5));
  assert.ok(!inside(r, 11, 5));
});

test('Input merges touch pedals into gas and brake', () => {
  const input = new Input({ addEventListener() {} });
  assert.ok(!input.gas && !input.brake);
  input.touch.gas = true;
  assert.ok(input.gas && !input.brake);
  input.touch.brake = true;
  assert.ok(input.brake);
});

test('tutorial: gas hint at the start, gone once moving, each hint once', () => {
  const t = new Tutorial();
  assert.equal(t.update(S), 'gas');
  assert.equal(t.update({ ...S, time: 1, speed: 5, x: 8 }), null);
  assert.equal(t.update({ ...S, time: 2, x: 20, speed: 5, coins: 1 }), 'coin');
  assert.equal(t.update({ ...S, time: 2 + HINT_TIME + 0.1, x: 80, speed: 5, coins: 1 }), 'brake'); // coin timed out
  assert.equal(t.update({ ...S, time: 20, x: 90, speed: 5, coins: 1 }), null);                       // brake timed out, nothing new
  assert.equal(t.update({ ...S, time: 21, x: 90, speed: 5, coins: 2, airborne: true, airTime: 0.5 }), 'air');
  assert.equal(t.update({ ...S, time: 30, x: 95, speed: 5, coins: 2, airborne: true, airTime: 0.5, tilt: 0 }), 'flip');
  assert.equal(t.update({ ...S, time: 40, x: 100, speed: 5, coins: 2, airborne: true, airTime: 1, tilt: 0 }), null); // all shown
});

test('tutorial: touch wording and only on an unfinished 1-1', () => {
  assert.notEqual(hintText('gas', true), hintText('gas', false));
  for (const id in HINTS) assert.ok(hintText(id, true) && hintText(id, false));
  assert.ok(wantsTutorial('1-1', { levels: {} }));
  assert.ok(!wantsTutorial('1-1', { levels: { '1-1': { stars: 1 } } }));
  assert.ok(!wantsTutorial('1-2', { levels: {} }));
});
