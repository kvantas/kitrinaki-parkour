// One attempt at a track: physics world, terrain, car, camera and the
// drive → explode → lost flow. Rendering and UI only read from it.

import { World } from '../physics/world.js';
import { Car } from './car.js';
import { Camera } from './camera.js';
import { buildTerrain, addTerrainToWorld, groundAt } from './terrain.js';

export const STEP = 1 / 120;
const LOST_DELAY = 1.5; // s between the explosion and the "Έχασες!" panel

export class Run {
  constructor(trackDef, carSpec) {
    this.trackDef = trackDef;
    this.world = new World();
    this.terrain = buildTerrain(trackDef);
    addTerrainToWorld(this.world, this.terrain, { friction: 1.0 });

    const startX = this.terrain.startX + 4;
    const g = groundAt(this.terrain, startX);
    this.car = new Car(this.world, carSpec, startX, g.y + 0.75);
    this.car.onExplode = () => this.onExplode();

    this.camera = new Camera();
    this.camera.snapTo(this.car.chassis);
    this.camera.minY = this.terrain.killY + 6;

    this.state = 'playing'; // 'playing' | 'exploding' | 'lost'
    this.time = 0;
    this.lostTimer = 0;
    this.particles = [];
    this.flash = 0;
  }

  setInput(gas, brake) {
    this.car.input.gas = gas;
    this.car.input.brake = brake;
  }

  fixedUpdate(dt = STEP) {
    for (const b of this.world.bodies) { b.prevX = b.x; b.prevY = b.y; b.prevAngle = b.angle; }

    if (this.state === 'playing') {
      this.time += dt;
      if (this.car.chassis.y < this.terrain.killY) this.car.explode();
    } else {
      this.lostTimer += dt;
      if (this.state === 'exploding' && this.lostTimer >= LOST_DELAY) this.state = 'lost';
    }

    this.car.update(dt);
    this.world.step(dt);
    this.camera.update(dt, this.car.chassis);
    this.updateParticles(dt);
  }

  onExplode() {
    this.state = 'exploding';
    this.lostTimer = 0;
    this.flash = 1;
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
}
