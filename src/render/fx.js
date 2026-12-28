// Cosmetic effects driven by Run events: particles, explosion, confetti, shake.
// Purely visual, so it may use Math.random; nothing here touches the physics.

import { groundAt } from '../game/terrain.js';
import { paletteFor } from './palettes.js';
import { counterAt } from './hud.js';
import { loopDepth } from './loops.js';
import { Shake } from './shake.js';

const MAX_PARTICLES = 400;
const SCRAPE_TRAUMA = 0.32;   // shake while the chassis scrapes along the ground
const FIRE = ['#fff4b0', '#ffc030', '#ff6020', '#a02010', '#402018'];
const CONFETTI = ['#ff4a4a', '#ffd21f', '#3ad04a', '#4aa8f0', '#ffffff', '#c04af0'];
const EMBERS = ['#fff4b0', '#ffc030', '#ff8020'];
const EXHAUST = { idle: 3, gas: 16 };   // smoke puffs per second
const FACE_TIME = 1.4;                  // s the driver smiles after a trick, a flag or the finish
// What the wheels throw up on each surface: colours, gravity, drag, life (s), size, rate factor.
// Grass uses the world's own dust; `wet`: water when it rains.
const SPRAY = {
  grass: { colors: null, chips: ['#6fce4a', '#3f8f3a'], rate: 1 },
  sand: { colors: ['#f6dc9c', '#e8c47c', '#d8ac64'], rate: 1.3, size: [1, 3] },
  snow: { colors: ['#ffffff', '#eaf4ff', '#cfe0f4'], rate: 1.4, size: [1, 3], g: 6, drag: 1, grow: 0 },
  ice: { colors: ['#e8fcff', '#ffffff', '#9ae0f8'], rate: 0.5, size: [1, 1], g: 9, drag: 0.5, grow: 0 },
  asphalt: { colors: ['#a0a4ac', '#80848c'], rate: 0.5, wet: { colors: ['#c8d4ec', '#e8f0ff', '#98a8cc'], rate: 1.6, size: [1, 2], g: 11, drag: 0.6, grow: 0 } },
  rock: { colors: ['#9a9aa2', '#7a7a82'], chips: ['#56565e', '#a8a8b0'], rate: 0.6 },
  oil: { colors: ['#b48cf0', '#5cc8d0', '#4c4668'], rate: 0.5, size: [1, 1], g: 9, drag: 0.5, grow: 0 },
  glass: { colors: ['#ffd0e0', '#c86c94', '#7a3c60'], rate: 0.5, size: [1, 1], g: 9, drag: 0.5, grow: 0 },
  regolith: { colors: ['#c8c0d8', '#aaa2b8', '#8a8298'], rate: 1, size: [1, 2], g: 3, drag: 0, grow: 0, life: [0.8, 1.5] },   // no air: clean arcs
  metal: { colors: ['#ffe890', '#ffc040'], rate: 0.25, size: [1, 1], g: 12, drag: 0, grow: 0, life: [0.15, 0.3] },
  wood: { colors: ['#d8b48a', '#b08a5a'], rate: 0.3 },
};
const SPEED_LINES = 15;                 // m/s above which wind streaks trail the car

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 3×5 digits and '+', row by row.
const GLYPHS = {
  '+': '000010111010000', 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111',
  4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111',
};

export function drawText(ctx, str, x, y, color) {
  for (const [dx, dy, col] of [[1, 1, '#000'], [0, 0, color]]) {
    ctx.fillStyle = col;
    [...str].forEach((ch, i) => {
      const g = GLYPHS[ch];
      for (let k = 0; k < 15; k++) if (g[k] === '1') ctx.fillRect(x + i * 4 + (k % 3) + dx, y + Math.floor(k / 3) + dy, 1, 1);
    });
  }
}

export class Fx {
  constructor() {
    this.parts = [];
    this.shake = new Shake();
    this.t = 0;
    this.flash = 0;
    this.debug = false;   // F3 overlay
    this.fps = 0;         // smoothed frames per second, shown by the overlay
    this.pal = null;
    this.dust = [0, 0];   // fractional spawn counters per wheel
    this.sparks = 0;
    this.boosting = 0;
    this.smoke = 0;
    this.wind = 0;
    this.driver = { face: 'calm', lean: 0, bob: 0, happy: 0 };   // read by the renderer
    this.depth = null;    // lane of the car on a loop { depth, slant }, eased (see loops.js)
    this.later = [];      // [time, function]: effects that start with a delay
  }

  reset() {
    this.parts.length = 0;
    this.shake.trauma = 0;
    this.flash = 0;
    this.later.length = 0;
    this.depth = null;
    this.driver.happy = 0;
  }

  add(p) {
    if (this.parts.length >= MAX_PARTICLES) return;
    this.parts.push({ vx: 0, vy: 0, g: 0, drag: 0, age: 0, life: 1, size: 1, grow: 0, fade: false, layer: 1, kind: 'rect', ...p });
  }

  // Consume Run events (the caller empties the array afterwards).
  handle(events, run) {
    this.pal = paletteFor(run.trackDef);
    for (const e of events) {
      if (e.type === 'trick' || e.type === 'flag' || e.type === 'finish') this.driver.happy = FACE_TIME;
      if (e.type === 'land') this.driver.bob = Math.min(2, e.speed / 5);
      if (e.type === 'coin') this.coin(e);
      else if (e.type === 'flag') this.sparkle(e.x, e.y + 3, 12, ['#7dff8a', '#ffffff'], 5);
      else if (e.type === 'trick') this.sparkle(e.x, e.y, 14, ['#ffe860', '#ffffff', '#ff9a30'], 6);
      else if (e.type === 'land') this.land(e, run);
      else if (e.type === 'explode') this.explode(e, run);
      else if (e.type === 'finish') { this.confetti(e); this.fireworks(e); }
      else if (e.type === 'boost') this.streaks(e.x, e.y, 12);
      else if (e.type === 'spring' || e.type === 'piston') this.spring(e);
      else if (e.type === 'hop') for (let i = 0; i < 6; i++) this.dustPuff(e.x, e.y - 0.6, (i % 2 ? 1 : -1) * rnd(1, 4), rnd(0, 0.4));
      else if (e.type === 'crumble' || e.type === 'snap') this.crumble(e);
      else if (e.type === 'creak' && e.hard > 1.2) this.splinters(e);
    }
  }

  sparkle(x, y, n, colors, speed) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(0.4, 1) * speed;
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 8, life: rnd(0.3, 0.6), size: Math.random() < 0.3 ? 2 : 1, color: pick(colors), fade: true });
    }
  }

  coin(e) {
    this.sparkle(e.x, e.y, 8, ['#ffe860', '#fff8c0', '#ffffff'], 4);
    this.add({ kind: 'star', x: e.x, y: e.y, life: 0.3, size: 4, color: '#ffffff' });
    this.add({ kind: 'ring', x: e.x, y: e.y, life: 0.25, size: 3, grow: 40, color: '#ffe860', fade: true });
    this.add({ kind: 'fly', x: e.x, y: e.y, life: 0.45 });   // the coin flies to the counter
  }

  land(e, run) {
    const n = clamp(Math.round(e.speed * 1.6), 3, 28);
    for (const w of run.car.wheels) for (let i = 0; i < n / 2; i++) this.dustPuff(w.body.x, w.body.y - w.radius + 0.1, rnd(-1, 1) * (2 + e.speed * 0.35), rnd(0.3, 1.3));
    if (e.speed > 6) this.shake.add(clamp((e.speed - 6) / 16, 0, 0.5));
    if (e.speed > 8) {   // hard landing: a ring of dust spreading along the ground
      const c = run.car.chassis;
      this.add({ kind: 'ring', x: c.x, y: c.y - 0.5, life: 0.3, size: 6, grow: 70, color: this.pal.dust, fade: true, layer: 0, flat: true });
    }
  }

  dustPuff(x, y, vx, vy) {
    this.add({ x, y, vx, vy, g: -1.2, drag: 2, life: rnd(0.35, 0.8), size: Math.random() < 0.5 ? 2 : 3, grow: 5, color: this.pal.dust, fade: true, layer: 0 });
  }

  // One bit of what a wheel throws up from the surface it drives on.
  spray(s, x, y, vx, vy) {
    if (s.chips && Math.random() < 0.3) {
      this.add({ x, y, vx: vx * 1.4, vy: vy * 1.6 + 1, g: 12, drag: 0.5, life: rnd(0.3, 0.6), size: 1, color: pick(s.chips), layer: 0 });
    } else if (s.g) {   // falls back in an arc
      this.add({ x, y, vx: vx * 1.5, vy: vy * 1.5 + rnd(0.5, 2), g: s.g, drag: s.drag, life: rnd(...(s.life ?? [0.35, 0.7])), size: Math.round(rnd(...s.size)), grow: s.grow, color: pick(s.colors), fade: true, layer: 0 });
    } else {            // hangs in the air as dust
      this.add({ x, y, vx, vy, g: -1.2, drag: 2, life: rnd(0.35, 0.8), size: Math.round(rnd(...(s.size ?? [2, 3]))), grow: 5, color: s.colors ? pick(s.colors) : this.pal.dust, fade: true, layer: 0 });
    }
  }

  // Rockets bursting over the finish line, one after the other.
  fireworks(e) {
    [0.15, 0.5, 0.8, 1.15, 1.5].forEach((delay, i) => this.later.push([this.t + delay, () => {
      const x = e.x + [-3, 4, 0, -5, 6][i], y = e.y + 7 + (i * 1.7) % 3, colors = [pick(CONFETTI), pick(CONFETTI), '#ffffff'];
      this.add({ kind: 'ring', x, y, life: 0.3, size: 2, grow: 60, color: colors[0], fade: true });
      for (let k = 0; k < 26; k++) {
        const a = k / 26 * Math.PI * 2, s = k % 2 ? 7 : 4.5;
        this.add({ kind: 'ember', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 3.5, drag: 1.6, life: rnd(0.7, 1.2), color: colors[k % 3] });
      }
    }]));
  }

  // Follows the car from lane to lane without jumps.
  updateDepth(dt, run) {
    const on = loopDepth(run);
    if (!on) { this.depth = null; return; }
    const last = this.depth?.depth ?? on.depth;
    this.depth = { slant: on.slant, depth: last + (on.depth - last) * Math.min(1, dt * 14) };
  }

  // The driver leans against the acceleration, looks scared in a long fall and smiles after a trick.
  updateDriver(dt, run) {
    const d = this.driver, { car } = run, c = car.chassis, { gas, brake } = car.input;
    d.happy = Math.max(0, d.happy - dt);
    const lean = car.airborne ? 0 : gas ? -1 : brake ? 1 : 0;
    d.lean += (lean - d.lean) * Math.min(1, dt * 8);
    d.bob += ((car.airborne && c.vy < -3 ? -1 : 0) - d.bob) * Math.min(1, dt * 9);
    d.face = car.airborne && (c.vy < -9 || c.cos < 0.1) ? 'scared' : d.happy > 0 || run.state === 'finished' ? 'happy' : 'calm';
  }

  // Speed lines trailing behind the car.
  streaks(x, y, n) {
    for (let i = 0; i < n; i++) {
      this.add({ kind: 'streak', x: x + rnd(-1.5, 0.5), y: y + rnd(-0.6, 0.9), vx: -rnd(6, 12), life: rnd(0.15, 0.35), size: 4 + Math.floor(rnd(0, 8)),
        color: pick(['#ffffff', '#9ae8ff', '#4ab8ff']), fade: true, layer: 0 });
    }
  }

  // Ring of dust and sparkles flying out from the pad.
  spring(e) {
    for (let i = 0; i < 12; i++) this.dustPuff(e.x, e.y - 0.3, (i % 2 ? 1 : -1) * rnd(2, 7), rnd(0, 0.6));
    this.sparkle(e.x, e.y, 8, ['#ffd21f', '#ff6a50', '#ffffff'], 5);
    this.shake.add(0.15);
  }

  // Bits of wood shaken off a rope bridge by a heavy landing.
  splinters(e) {
    for (let i = 0; i < Math.min(5, 1 + e.hard); i++) {
      this.add({ x: e.x + rnd(-0.6, 0.6), y: e.y - 0.1, vx: rnd(-1, 1), vy: rnd(-1.5, 0.5), g: 9, life: rnd(0.4, 0.9), size: Math.random() < 0.3 ? 2 : 1, color: pick(['#b07840', '#744a22', '#d8a06a']), layer: 0 });
    }
  }

  crumble(e) {
    for (let i = 0; i < 6; i++) {
      this.add({ kind: 'debris', x: e.x + rnd(-0.7, 0.7), y: e.y + 0.2, vx: rnd(-1.5, 1.5), vy: rnd(0.5, 2.5), g: 14, life: rnd(0.8, 1.4),
        size: 2 + Math.floor(rnd(0, 2)), h: 1 + Math.floor(rnd(0, 2)), color: pick(['#b07840', '#744a22', '#d8a06a']), angle: rnd(0, 6), spin: rnd(-10, 10), bounces: 0 });
    }
    for (let i = 0; i < 3; i++) this.dustPuff(e.x + rnd(-0.7, 0.7), e.y + 0.2, rnd(-1, 1), rnd(0.2, 1));
  }

  // Lava: a fountain of glowing blobs and embers drifting up, on top of the usual blast.
  lavaBurst(e) {
    for (let i = 0; i < 16; i++) {
      this.add({ x: e.x + rnd(-0.8, 0.8), y: e.y, vx: rnd(-3, 3), vy: rnd(5, 11), g: 16, life: rnd(0.6, 1.1), size: 2 + Math.floor(rnd(0, 2)), color: pick(FIRE.slice(0, 3)), fade: true });
    }
    for (let i = 0; i < 24; i++) {
      this.add({ x: e.x + rnd(-1.5, 1.5), y: e.y + rnd(0, 0.5), vx: rnd(-1, 1), vy: rnd(1, 4), g: -1.5, drag: 0.4, life: rnd(1.2, 2.4), color: pick(['#ffc030', '#ff7a20', '#fff4b0']), fade: true });
    }
  }

  explode(e, run) {
    if (e.cause === 'lava') this.lavaBurst(e);
    this.flash = 1;
    this.shake.add(0.95);
    this.add({ kind: 'ring', x: e.x, y: e.y, life: 0.35, size: 4, grow: 160, color: '#fff8e0', fade: true });
    this.add({ kind: 'ring', x: e.x, y: e.y, life: 0.5, size: 2, grow: 90, color: '#ffc030', fade: true });
    for (let i = 0; i < 26; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(3, 12);
      this.add({ kind: 'ember', x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 3, g: 9, drag: 1.2, life: rnd(0.5, 1.4), color: pick(EMBERS) });
    }
    this.add({ kind: 'fire', x: e.x, y: e.y, life: 0.55, size: 3, grow: 42 });
    for (let i = 0; i < 10; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(1, 6);
      this.add({ kind: 'fire', x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 1, drag: 1.5, life: rnd(0.3, 0.6), size: rnd(2, 4), grow: rnd(10, 26) });
    }
    for (let i = 0; i < 14; i++) {
      this.add({ x: e.x + rnd(-0.6, 0.6), y: e.y + rnd(-0.3, 0.6), vx: rnd(-1.5, 1.5) + e.vx * 0.1, vy: rnd(1, 3), g: -1, drag: 0.6,
        life: rnd(1.4, 2.8), size: 3, grow: rnd(6, 14), color: pick(['#2e2a30', '#444', '#5a5660', '#777']), fade: true, layer: 0 });
    }
    const colors = [run.car.spec.color, run.car.spec.color, '#3a3a42', '#5a5a62', '#c04010'];
    for (let i = 0; i < 28; i++) {
      const a = rnd(0.2, Math.PI - 0.2), s = rnd(3, 11);
      this.add({ kind: 'debris', x: e.x, y: e.y, vx: Math.cos(a) * s * rnd(-1.2, 1.2) + e.vx * 0.3, vy: Math.sin(a) * s, g: 16,
        life: rnd(2, 3.5), size: 2 + Math.floor(Math.random() * 3), h: 1 + Math.floor(Math.random() * 3), color: pick(colors),
        angle: rnd(0, 6), spin: rnd(-14, 14), bounces: 0 });
    }
  }

  confetti(e) {
    for (let i = 0; i < 90; i++) {
      this.add({ kind: 'confetti', x: e.x + rnd(-2, 2), y: e.y + 5.5, vx: rnd(-5, 5), vy: rnd(2, 9), g: 7, drag: 0.8, life: rnd(2, 3.2),
        color: pick(CONFETTI), phase: rnd(0, 6) });
    }
  }

  update(dt, run) {
    this.t += dt;
    this.shake.update(dt);
    this.flash = Math.max(0, this.flash - dt * 3);
    this.pal = paletteFor(run.trackDef);
    this.scraping = false;
    this.updateDepth(dt, run);
    const from = this.parts.length;
    if (run.state === 'playing') this.emit(dt, run);
    if (this.depth?.depth) for (let i = from; i < this.parts.length; i++) {   // dust starts where the car is drawn
      this.parts[i].x += this.depth.slant.x * this.depth.depth / 16;
      this.parts[i].y -= this.depth.slant.y * this.depth.depth / 16;
    }
    this.updateDriver(dt, run);
    while (this.later.length && this.later[0][0] <= this.t) this.later.shift()[1]();

    const parts = this.parts;
    let n = 0;
    for (const p of parts) {
      p.age += dt;
      p.vy -= p.g * dt;
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; }
      if (p.kind === 'confetti') p.vx += Math.sin(p.age * 8 + p.phase) * 6 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'debris') this.bounceDebris(p, dt, run);
      if (p.age < p.life) parts[n++] = p; // compact in place: no new array every frame
    }
    parts.length = n;
  }

  // Debris bounces once off the ground, then slides to a stop.
  bounceDebris(p, dt, run) {
    p.angle += p.spin * dt;
    const gy = groundAt(run.terrain, p.x).y;
    if (gy === -Infinity || p.y >= gy + 0.05) return;
    p.y = gy + 0.05;
    if (p.bounces++ === 0) { p.vy = Math.abs(p.vy) * 0.4; p.vx *= 0.6; p.spin *= 0.5; }
    else { p.vy = 0; p.vx *= 0.8; p.spin = 0; }
  }

  // Dust from the driven wheels and sparks when the chassis scrapes.
  emit(dt, run) {
    const car = run.car, fwd = car.forwardSpeed, speed = Math.abs(fwd);
    const pushing = car.input.gas || car.input.brake;
    const dir = Math.abs(fwd) > 1 ? Math.sign(fwd) : 1;
    car.wheels.forEach((w, i) => {
      const ground = w.drive && (pushing || speed > 4) && w.body.contacts[0];
      if (!ground) return;
      const look = SPRAY[ground.shapeA.userData?.surface ?? ground.shapeB.userData?.surface] ?? SPRAY.grass;
      const s = look.wet && this.pal.weather === 'rain' ? look.wet : look;
      this.dust[i] += ((pushing ? 26 : 0) + Math.min(speed, 18) * 1.2) * s.rate * dt;
      for (; this.dust[i] >= 1; this.dust[i]--) {
        this.spray(s, w.body.x - dir * 0.5, w.body.y - w.radius + 0.08, -dir * rnd(0.5, 2.5), rnd(0.5, 1.5));
      }
    });

    if (!this.pal.airless && car.state === 'driving') {   // exhaust smoke from the back of the car
      const c = car.chassis, rear = rearOf(car.spec), cos = Math.cos(c.angle), sin = Math.sin(c.angle);
      this.smoke += (car.input.gas ? EXHAUST.gas : EXHAUST.idle) * dt;
      for (; this.smoke >= 1; this.smoke--) {
        this.add({ x: c.x + rear.x * cos - rear.y * sin, y: c.y + rear.x * sin + rear.y * cos, vx: -cos * rnd(0.5, 1.5) + c.vx * 0.4, vy: rnd(0.3, 0.9),
          g: -0.8, drag: 2.5, life: rnd(0.4, 0.8), size: 1, grow: 7, color: pick(['#d8d8e0', '#b4b4bc', '#9a9aa4']), fade: true, layer: 0 });
      }
    }
    if (speed > SPEED_LINES) {   // wind streaks at high speed
      this.wind += (speed - SPEED_LINES) * 5 * dt;
      for (; this.wind >= 1; this.wind--) {
        const c = car.chassis;
        this.add({ kind: 'streak', x: c.x + rnd(-2, 2), y: c.y + rnd(-1.2, 1.6), vx: c.vx * 0.2, life: rnd(0.1, 0.22), size: 6 + Math.floor(rnd(0, 10)),
          color: '#ffffff', fade: true, layer: 1 });
      }
    }

    if (run.objects.some(o => o.on)) {   // on a boost pad
      this.boosting += 70 * dt;
      for (; this.boosting >= 1; this.boosting--) this.streaks(car.chassis.x - 0.5, car.chassis.y, 1);
    }

    const c = car.chassis;
    const contact = c.contacts[0]?.points[0];
    if (contact && Math.hypot(c.vx, c.vy) > 3) {
      this.scraping = true;
      this.sparks += 70 * dt;
      for (; this.sparks >= 1; this.sparks--) {
        this.add({ x: contact.x, y: contact.y, vx: Math.sign(c.vx || 1) * rnd(-1, 4) , vy: rnd(1, 4), g: 14, life: rnd(0.15, 0.4),
          color: pick(['#fff4b0', '#ffc030', '#ff8020']) });
      }
      if (this.shake.trauma < SCRAPE_TRAUMA) this.shake.add(dt * 2);
    }
  }

  // layer 0 is drawn behind the car (smoke, dust), layer 1 in front.
  draw(ctx, view, layer) {
    for (const p of this.parts) {
      if (p.layer !== layer) continue;
      const x = view.sx(p.x), y = view.sy(p.y), f = p.age / p.life;
      ctx.globalAlpha = p.fade ? Math.ceil((1 - f) * 4) / 4 : 1;
      ctx.fillStyle = p.color;
      if (p.kind === 'rect') {
        const s = Math.round(p.size + p.grow * p.age);
        ctx.fillRect(x - (s >> 1), y - (s >> 1), s, s);
      } else if (p.kind === 'fire') {   // two-tone ball: a hotter core inside
        const k = Math.min(4, Math.floor(f * 5)), r = Math.round(p.size + p.grow * p.age);
        ctx.fillStyle = FIRE[k]; blockyDisc(ctx, x, y, r);
        if (k < 4 && r > 3) { ctx.fillStyle = FIRE[Math.max(0, k - 1)]; blockyDisc(ctx, x - 1, y - 1, Math.round(r * 0.55)); }
      } else if (p.kind === 'ring') {
        ring(ctx, x, y, Math.round(p.size + p.grow * p.age), p.flat);
      } else if (p.kind === 'star') {
        const arm = Math.max(1, Math.round(p.size * (1 - f)));
        ctx.fillRect(x - arm, y, 2 * arm + 1, 1); ctx.fillRect(x, y - arm, 1, 2 * arm + 1);
      } else if (p.kind === 'ember') {
        ctx.fillStyle = f > 0.6 ? '#a02010' : p.color;
        if ((p.age * 20 + p.x) % 3 > 0.6) ctx.fillRect(x, y, 1, 1);
      } else if (p.kind === 'debris') {
        const swap = Math.floor(p.angle / (Math.PI / 3)) % 2 !== 0;
        const w = swap ? p.h : p.size, h = swap ? p.size : p.h;
        ctx.fillRect(x - (w >> 1), y - (h >> 1), w, h);
      } else if (p.kind === 'fly') {   // from where the coin was to the counter, faster and faster
        p.from ??= [x, y];
        const k = f * f, to = counterAt(view.W), cx = Math.round(p.from[0] + (to[0] - p.from[0]) * k), cy = Math.round(p.from[1] + (to[1] - p.from[1]) * k - Math.sin(f * Math.PI) * 14);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#a86a00'; ctx.fillRect(cx - 2, cy - 3, 5, 7); ctx.fillRect(cx - 3, cy - 2, 7, 5);
        ctx.fillStyle = '#ffd21f'; ctx.fillRect(cx - 2, cy - 2, 5, 5); ctx.fillStyle = '#fff08a'; ctx.fillRect(cx - 1, cy - 2, 2, 2);
      } else if (p.kind === 'streak') {
        ctx.fillRect(x, y, p.size, 1);
      } else if (p.kind === 'confetti') {
        const flip = Math.floor(p.age * 7 + p.phase) % 2 === 0;
        ctx.globalAlpha = f > 0.8 ? 0.5 : 1;
        ctx.fillRect(x, y, flip ? 2 : 3, flip ? 3 : 2);
      } else if (p.kind === 'text') {
        drawText(ctx, p.text, x, y, p.color);
      }
    }
    ctx.globalAlpha = 1;
  }
}

// Pixel circle outline; `flat` squashes it into a ground-hugging ellipse.
function ring(ctx, cx, cy, r, flat) {
  const n = Math.max(12, Math.round(r * 4)), ry = flat ? r * 0.25 : r;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * ry), 1, 1);
  }
}

// Back end of the car body (m, car frame), where the exhaust comes out; cached per car.
const rears = new WeakMap();
function rearOf(spec) {
  let r = rears.get(spec);
  if (!r) {
    const pts = spec.body.flat();
    r = { x: Math.min(...pts.map(p => p.x)) + 0.05, y: Math.min(...pts.map(p => p.y)) + 0.12 };
    rears.set(spec, r);
  }
  return r;
}

// Filled circle made of 2 px cells.
function blockyDisc(ctx, cx, cy, r) {
  for (let dy = -r; dy <= r; dy += 2) {
    const hw = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)) / 2) * 2;
    ctx.fillRect(cx - hw, cy + dy, 2 * hw + 2, 2);
  }
}
