// One attempt at a level: physics world, terrain, car, camera and the
// drive → explode → lost / finish flow. Rendering and UI only read from it.
//
// `run.events` collects what happened for rendering/audio, drained by the caller:
//   { type: 'coin', x, y } · { type: 'flag', x, y } · { type: 'trick', x, y, label, coins, kind: 'flip' | 'air' | 'perfect', n (flips, − = front) }
//   { type: 'land', x, y, speed }   (wheels down after ≥ 0.3 s in the air; speed = m/s down)
//   { type: 'explode', x, y, vx, vy, cause: 'crash' | 'fall' | 'lava' | 'landing' } · { type: 'finish', x, y }
//   { type: 'boost' | 'spring' | 'crumble', x, y }   (level objects, see objects.js)
//   { type: 'creak', x, y, hard }   (a wheel comes onto a timber of a rope bridge; hard = push in car weights)
//   { type: 'snap', x, y }   (the ropes of a rope bridge break)
//   { type: 'hop', x, y }   (gas + brake together while stuck, see car.js)
//
// Restarting from a checkpoint = a new Run with the options saved in
// `run.checkpoint`: { startX, time, collected: [coin indices], bonus }.

import { World } from '../physics/world.js';
import { Car } from './car.js';
import { Camera } from './camera.js';
import { buildTerrain, addTerrainToWorld, groundAt, resolveCoins } from './terrain.js';
import { Tricks } from './tricks.js';
import { createObjects } from './objects.js';
import { GROUND, LOOP_A, LOOP_B } from './layers.js';

export const STEP = 1 / 120;
const LOST_DELAY = 1.5;     // s between the explosion and the "Έχασες!" panel
const RESULT_DELAY = 1.2;   // s between crossing the line and the "Τερματισμός!" panel
const PICKUP_RADIUS = 1.0;  // m from chassis centre or a wheel centre (× the car's coin magnet)
const POPUP_LIFE = 2.2;     // s
const LAND_MIN_AIR = 0.3;   // s in the air before a touchdown counts as a landing

// 0 stars = not finished; +1 finished, +1 every coin, +1 within the target time.
export function starsFor({ finished, collected, total, time, targetTime }) {
  if (!finished) return 0;
  return 1 + (collected >= total ? 1 : 0) + (time <= targetTime ? 1 : 0);
}

export class Run {
  constructor(trackDef, carSpec, opts = {}) {
    this.trackDef = trackDef;
    this.world = new World({ gravity: { x: 0, y: -(trackDef.gravity ?? 9.81) } });
    this.terrain = buildTerrain(trackDef);
    addTerrainToWorld(this.world, this.terrain);
    this.objects = createObjects(this.world, this.terrain, trackDef.objects);

    const startX = opts.startX ?? this.terrain.startX + 4;
    const g = groundAt(this.terrain, startX);
    const lift = Math.max(...carSpec.wheels.map(w => w.radius - w.y)) + 0.05; // wheels just above the ground
    this.car = new Car(this.world, carSpec, startX, g.y + lift);
    this.pickupRadius = PICKUP_RADIUS * (carSpec.magnet ?? 1);
    this.car.onExplode = () => this.onExplode();
    this.car.onHop = () => { const c = this.car.chassis; this.events.push({ type: 'hop', x: c.x, y: c.y }); };

    this.camera = new Camera();
    this.camera.snapTo(this.car.chassis);
    this.camera.minY = this.terrain.killY + 6;

    this.state = 'playing'; // 'playing' | 'exploding' | 'lost' | 'finished'
    this.time = opts.time ?? 0;
    this.lostTimer = 0;
    this.endTimer = 0;
    this.events = [];
    this.airTime = 0;
    this.airVy = 0;

    this.finishX = trackDef.finishX ?? this.terrain.endX - 12;
    this.targetTime = trackDef.targetTime ?? Infinity;
    const got = new Set(opts.collected ?? []);
    this.coins = resolveCoins(this.terrain, trackDef.coins).map((c, i) => ({ ...c, got: got.has(i) }));
    this.bonus = opts.bonus ?? 0;
    this.flags = (trackDef.checkpoints ?? []).map(x => ({ x, reached: x <= startX }));
    this.checkpoint = opts.startX === undefined ? null : { startX, time: this.time, collected: [...got], bonus: this.bonus };
    this.tricks = new Tricks();
    this.popups = [];     // { text, coins, age }
    this.loopB = false;   // car is on the second half of a loop (see updateLoops)
  }

  get coinsCollected() { return this.coins.reduce((n, c) => n + (c.got ? 1 : 0), 0); }

  // Everything the results panel needs.
  get result() {
    const finished = this.state === 'finished';
    const collected = this.coinsCollected, total = this.coins.length;
    return {
      finished, collected, total, bonus: this.bonus, time: this.time, targetTime: this.targetTime,
      stars: starsFor({ finished, collected, total, time: this.time, targetTime: this.targetTime }),
    };
  }

  setInput(gas, brake) {
    if (this.state === 'finished') return; // handbrake holds the car
    this.car.input.gas = gas;
    this.car.input.brake = brake;
  }

  fixedUpdate(dt = STEP) {
    for (const b of this.world.bodies) { b.prevX = b.x; b.prevY = b.y; b.prevAngle = b.angle; }

    if (this.state === 'playing') {
      this.time += dt;
      if (this.car.chassis.y < this.terrain.killY) this.car.explode('fall');
      this.updateLoops();
    } else if (this.state === 'finished') {
      this.endTimer += dt;
    } else {
      this.lostTimer += dt;
      if (this.state === 'exploding' && this.lostTimer >= LOST_DELAY) this.state = 'lost';
    }

    this.car.update(dt);
    for (const o of this.objects) o.update(dt, this);
    this.world.step(dt);
    if (this.state === 'playing') this.updateProgress(dt);
    // After an explosion the view stays on the blast, not on the flying wreck.
    this.camera.update(dt, this.blast ?? this.car.chassis, this.terrain.loops);
    for (const p of this.popups) p.age += dt;
    this.popups = this.popups.filter(p => p.age < POPUP_LIFE);
  }

  // A 360° loop is two one-sided arcs on different layers. The car collides
  // with the entry half (LOOP_A) until it is past the top, then with the exit
  // half (LOOP_B), and goes back to LOOP_A once it is clear of the loop.
  updateLoops() {
    const c = this.car.chassis;
    let inB = false;
    for (const l of this.terrain.loops) {
      const dx = c.x - l.x;
      if (dx < -l.r - 2 || dx > l.r + 2) continue;
      if (dx < 0 && c.y > l.y) l.passedTop = true;
      inB ||= !!l.passedTop;
    }
    for (const l of this.terrain.loops) if (Math.abs(c.x - l.x) > l.r + 2) l.passedTop = false;
    if (inB !== this.loopB) {
      this.loopB = inB;
      this.car.setMask(GROUND | (inB ? LOOP_B : LOOP_A));
    }
  }

  updateProgress(dt) {
    const car = this.car, c = car.chassis;

    const spots = [c, ...car.wheels.map(w => w.body)];
    for (const coin of this.coins) {
      if (coin.got || !spots.some(b => Math.hypot(b.x - coin.x, b.y - coin.y) < this.pickupRadius)) continue;
      coin.got = true;
      this.events.push({ type: 'coin', x: coin.x, y: coin.y });
    }

    for (const f of this.flags) {
      if (f.reached || c.x < f.x) continue;
      f.reached = true;
      this.events.push({ type: 'flag', x: f.x, y: groundAt(this.terrain, f.x).y });
      this.checkpoint = {
        startX: f.x, time: this.time, bonus: this.bonus,
        collected: this.coins.flatMap((k, i) => (k.got ? [i] : [])),
      };
    }

    this.trackAir(dt);

    const events = this.tricks.update(dt, {
      airborne: car.airborne, angle: c.angle, wheels: car.wheelsOnGround,
      groundAngle: groundAt(this.terrain, c.x).angle, exploded: car.state !== 'driving',
    });
    for (const e of events) {
      this.bonus += e.coins;
      this.popups.push({ text: e.label, coins: e.coins, age: 0 });
      this.events.push({ type: 'trick', kind: e.type, n: e.n, x: c.x, y: c.y, label: e.label, coins: e.coins });
    }

    if (c.x >= this.finishX) {
      this.state = 'finished';
      this.events.push({ type: 'finish', x: this.finishX, y: groundAt(this.terrain, this.finishX).y });
      this.endTimer = 0;
      car.input.gas = false; car.input.brake = false; car.input.handbrake = true;
    }
  }

  // Emits 'land' when the wheels touch down after a real jump.
  trackAir(dt) {
    const c = this.car.chassis;
    if (this.car.airborne) {
      this.airTime += dt;
      this.airVy = c.vy;
      return;
    }
    if (this.airTime >= LAND_MIN_AIR) this.events.push({ type: 'land', x: c.x, y: c.y, speed: Math.max(0, -this.airVy) });
    this.airTime = 0;
  }

  onExplode() {
    if (this.state !== 'playing') return; // crashing after the finish line is harmless
    this.state = 'exploding';
    this.lostTimer = 0;
    this.tricks.reset();
    const c = this.car.chassis;
    this.blast = { x: c.x, y: c.y, vx: 0 };
    this.events.push({ type: 'explode', x: c.x, y: c.y, vx: c.vx, vy: c.vy, cause: this.car.cause });
  }

  get resultsReady() { return this.state === 'finished' && this.endTimer >= RESULT_DELAY; }
}
