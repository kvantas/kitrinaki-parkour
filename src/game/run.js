// One attempt at a level: physics world, terrain, car, camera and the
// drive → explode → lost / finish flow. Rendering and UI only read from it.
//
// Restarting from a checkpoint = a new Run with the options saved in
// `run.checkpoint`: { startX, time, collected: [coin indices], bonus }.

import { World } from '../physics/world.js';
import { Car } from './car.js';
import { Camera } from './camera.js';
import { buildTerrain, addTerrainToWorld, groundAt, resolveCoins } from './terrain.js';
import { Tricks } from './tricks.js';
import { GROUND, LOOP_A, LOOP_B } from './layers.js';

export const STEP = 1 / 120;
const LOST_DELAY = 1.5;     // s between the explosion and the "Έχασες!" panel
const RESULT_DELAY = 1.2;   // s between crossing the line and the "Τερματισμός!" panel
const PICKUP_RADIUS = 1.0;  // m from chassis centre or a wheel centre
const POPUP_LIFE = 2.2;     // s

// 0 stars = not finished; +1 finished, +1 every coin, +1 within the target time.
export function starsFor({ finished, collected, total, time, targetTime }) {
  if (!finished) return 0;
  return 1 + (collected >= total ? 1 : 0) + (time <= targetTime ? 1 : 0);
}

export class Run {
  constructor(trackDef, carSpec, opts = {}) {
    this.trackDef = trackDef;
    this.world = new World();
    this.terrain = buildTerrain(trackDef);
    addTerrainToWorld(this.world, this.terrain, { friction: 1.0 });

    const startX = opts.startX ?? this.terrain.startX + 4;
    const g = groundAt(this.terrain, startX);
    this.car = new Car(this.world, carSpec, startX, g.y + 0.75);
    this.car.onExplode = () => this.onExplode();

    this.camera = new Camera();
    this.camera.snapTo(this.car.chassis);
    this.camera.minY = this.terrain.killY + 6;

    this.state = 'playing'; // 'playing' | 'exploding' | 'lost' | 'finished'
    this.time = opts.time ?? 0;
    this.lostTimer = 0;
    this.endTimer = 0;
    this.particles = [];
    this.flash = 0;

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
      if (this.car.chassis.y < this.terrain.killY) this.car.explode();
      this.updateLoops();
    } else if (this.state === 'finished') {
      this.endTimer += dt;
    } else {
      this.lostTimer += dt;
      if (this.state === 'exploding' && this.lostTimer >= LOST_DELAY) this.state = 'lost';
    }

    this.car.update(dt);
    this.world.step(dt);
    if (this.state === 'playing') this.updateProgress(dt);
    this.camera.update(dt, this.car.chassis);
    this.updateParticles(dt);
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
      if (!coin.got && spots.some(b => Math.hypot(b.x - coin.x, b.y - coin.y) < PICKUP_RADIUS)) coin.got = true;
    }

    for (const f of this.flags) {
      if (f.reached || c.x < f.x) continue;
      f.reached = true;
      this.checkpoint = {
        startX: f.x, time: this.time, bonus: this.bonus,
        collected: this.coins.flatMap((k, i) => (k.got ? [i] : [])),
      };
    }

    const events = this.tricks.update(dt, {
      airborne: car.airborne, angle: c.angle, wheels: car.wheelsOnGround,
      groundAngle: groundAt(this.terrain, c.x).angle, exploded: car.state !== 'driving',
    });
    for (const e of events) {
      this.bonus += e.coins;
      this.popups.push({ text: e.label, coins: e.coins, age: 0 });
    }

    if (c.x >= this.finishX) {
      this.state = 'finished';
      this.endTimer = 0;
      car.input.gas = false; car.input.brake = false; car.input.handbrake = true;
    }
  }

  onExplode() {
    if (this.state !== 'playing') return; // crashing after the finish line is harmless
    this.state = 'exploding';
    this.lostTimer = 0;
    this.flash = 1;
    this.tricks.reset();
    const c = this.car.chassis;
    const colors = ['#fff4b0', '#ffb030', '#ff6020', '#c03010', '#555', '#888'];
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 9;
      this.particles.push({
        x: c.x, y: c.y, vx: Math.cos(a) * s + c.vx * 0.3, vy: Math.sin(a) * s + 3,
        life: 0.6 + Math.random() * 1.2, age: 0, size: 1 + Math.floor(Math.random() * 3),
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  updateParticles(dt) {
    this.flash = Math.max(0, this.flash - dt * 3);
    for (const p of this.particles) {
      p.age += dt;
      p.vy -= 9.81 * 0.6 * dt;
      p.vx *= 0.99; p.vy *= 0.99;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    this.particles = this.particles.filter(p => p.age < p.life);
  }

  get resultsReady() { return this.state === 'finished' && this.endTimer >= RESULT_DELAY; }
}
