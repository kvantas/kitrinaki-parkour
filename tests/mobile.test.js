import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitScale, needsRotate, inside, panelZoom, viewWidth } from '../src/ui/layout.js';
import { Tutorial, hintText, wantsTutorial, HINT_TIME, HINTS } from '../src/game/tutorial.js';
import { Input } from '../src/core/input.js';
import { setupPedals } from '../src/ui/touch.js';
import { readFileSync } from 'node:fs';

const S = { time: 0, x: 4, speed: 0, airborne: false, airTime: 0, tilt: 1, coins: 0 };

test('fitScale: integer when it fills enough, fractional otherwise', () => {
  assert.equal(fitScale(1920, 1080, 384, 216), 5);              // exact fit
  assert.equal(fitScale(844, 390, 384, 216), 390 / 216);        // phone: 1.8 → fractional, not 1
  assert.equal(fitScale(1000, 600, 384, 216), 1000 / 384);       // 2.6: 2 fills only 77 %, so fractional
  assert.equal(fitScale(800, 450, 384, 216), 2);                // 2.08 → 2
  assert.equal(fitScale(300, 200, 384, 216), 300 / 384);        // smaller than the canvas
  assert.equal(fitScale(0, 0, 384, 216), 1);
});

test('viewWidth: wider screens show more, 16:9 and narrower ones the standard picture', () => {
  assert.equal(viewWidth(1920, 5, 384, 560), 384);
  assert.equal(viewWidth(1024, 1024 / 384, 384, 560), 384);           // tablet, limited by its width
  const scale = 330 / 216, w = viewWidth(740, scale, 384, 560);       // phone
  assert.ok(w % 2 === 0 && w * scale >= 740 && (w - 2) * scale < 740, `${w}`);
  assert.equal(viewWidth(3440, 5, 384, 560), 560);
});

test('panelZoom: a small panel fills the screen, a full one keeps its size', () => {
  assert.ok(Math.abs(panelZoom(400, 180, 740, 330) - 330 * 0.94 / 180) < 1e-9);
  assert.equal(panelZoom(580, 325, 740, 330), 1);
  assert.equal(panelZoom(100, 50, 740, 330), 1.8);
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

// A pedal on a page without a browser: `on` / `doc` hold the listeners by event type.
function fakePedal() {
  const on = {}, doc = {}, state = {};
  const listen = to => ({ addEventListener: (type, fn, opts) => { to[type] = { fn, opts }; } });
  const el = { ...listen(on), classList: { toggle() {} }, setPointerCapture() {}, contains: t => t === el };
  const releaseAll = setupPedals({ gas: el }, state, listen(doc));
  const press = pointerId => on.pointerdown.fn({ pointerId, preventDefault() {} });
  return { on, doc, state, el, releaseAll, press };
}

test('a pedal does not stick: lost pointerup, or hidden while held', () => {
  const p = fakePedal();
  p.press(1);
  p.doc.touchstart.fn({ touches: [{ target: p.el }, { target: {} }] });   // another finger elsewhere
  assert.equal(p.state.gas, true);
  p.doc.touchend.fn({ touches: [{ target: {} }] });                       // the pedal's finger is gone, no pointerup came
  assert.equal(p.state.gas, false);

  p.press(2);
  p.releaseAll();                                                         // the level ended with the finger down
  assert.equal(p.state.gas, false);
  p.press(3);
  p.on.pointerup.fn({ pointerId: 3 });
  assert.equal(p.state.gas, false);
});

test('holding a pedal does not select text on iOS', () => {
  const { on } = fakePedal();
  let prevented = false;
  on.touchstart.fn({ preventDefault() { prevented = true; } });
  assert.ok(prevented);
  assert.equal(on.touchstart.opts.passive, false);

  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const plain = css.match(/(?<!-)user-select: none/g).length;
  assert.equal(css.match(/-webkit-user-select: none/g).length, plain);
});
