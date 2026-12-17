import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Shake } from '../src/render/shake.js';
import { Camera, loopAt } from '../src/game/camera.js';

test('shake: offset grows with trauma², decays to zero', () => {
  const s = new Shake();
  assert.deepEqual(s.offset(), { x: 0, y: 0 });
  s.add(1);
  s.update(0.01);
  const big = Math.max(Math.abs(s.offset().x), Math.abs(s.offset().y));
  assert.ok(big >= 3 && big <= 6);
  for (let i = 0; i < 100; i++) s.update(0.02);
  assert.equal(s.trauma, 0);
  assert.deepEqual(s.offset(), { x: 0, y: 0 });
  s.add(5);
  assert.equal(s.trauma, 1);
});

test('camera: held at the loop centre inside a loop, lead does not flip, follows again outside', () => {
  const loops = [{ x: 100, y: 3.5, r: 3.5 }];
  assert.ok(loopAt(loops, 105));
  assert.equal(loopAt(loops, 106), null);

  const dt = 1 / 120;
  const cam = new Camera(100, 2);
  for (let i = 0; i < 240; i++) cam.update(dt, { x: 96, y: 0.5, vx: 12 }, loops); // drive in
  const body = { x: 100, y: 7, vx: 12, vy: 0 };
  let prevLead = cam.lead, maxJump = 0;
  for (let i = 0; i < 360; i++) {          // at the top of the loop, vx flips sign
    body.vx = i < 180 ? 12 : -12;
    cam.update(dt, body, loops);
    maxJump = Math.max(maxJump, Math.abs(cam.lead - prevLead));
    prevLead = cam.lead;
  }
  assert.ok(Math.abs(cam.y - 3.5) < 0.3, `camera y ${cam.y}`);
  assert.ok(Math.abs(cam.lead) < 0.5 && maxJump < 0.05);

  body.x = 120; body.y = 0.5; body.vx = 10;  // leaves the loop
  for (let i = 0; i < 480; i++) cam.update(dt, body, loops);
  assert.equal(cam.hold, 0);
  assert.ok(Math.abs(cam.y - 2) < 0.1);
});
