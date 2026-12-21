import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Shake } from '../src/render/shake.js';
import { Camera, loopAt } from '../src/game/camera.js';
import { buildTerrain, groundAt } from '../src/game/terrain.js';
import { LEVEL_LIST } from '../src/levels/index.js';
import { placeBuried, foreTop } from '../src/render/underground.js';
import { country } from '../src/render/scenes/country.js';
import { city } from '../src/render/scenes/city.js';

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

test('buried things: well inside the earth in every level of their world', () => {
  for (const [world, scene] of [['1', country], ['4', city]]) for (const level of LEVEL_LIST.filter(l => l.id.startsWith(`${world}-`))) {
    const terrain = buildTerrain(level), list = placeBuried(terrain, scene.buried);
    assert.ok(list.length > 10, `level ${level.id}: ${list.length} things`);
    for (const { item, x, y } of list) for (let px = x; px <= x + item.w; px += 4) {
      const top = -groundAt(terrain, px / 16).y * 16;
      assert.ok(y >= top + 1, `level ${level.id} x=${(px / 16).toFixed(1)}: top ${top.toFixed(1)}, thing at ${y}`);
    }
  }
});

test('foreground silhouettes stay below the ground line and sink away at pits', () => {
  const tops = new Float32Array(384).fill(150), item = { w: 40, h: 22 };
  assert.equal(foreTop(tops, 100, item, 216), 194);
  assert.ok(foreTop(new Float32Array(384).fill(200), 100, item, 216) >= 206, 'under a low track');
  for (let c = 120; c < 384; c++) tops[c] = Infinity;            // a pit from column 120 on
  assert.ok(foreTop(tops, 100, item, 216) >= 216, 'hidden while it overlaps the pit');
  let prev = Infinity;
  for (let x = 79; x > 20; x--) {                                 // moving away from the pit it rises smoothly
    const y = foreTop(tops, x, item, 216);
    assert.ok(y <= prev && (prev === Infinity || prev - y <= 3));
    prev = y;
  }
  assert.equal(prev, 194);
});
