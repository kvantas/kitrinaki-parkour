// World 6: Volcano («Ηφαίστειο»). Red rock, lava pools, crumbling bridges, lifts, launch buttons,
// timed drawbridges and the engine gates. The finale of the game, so the hardest world.
// Format: see world1.js; objects: src/game/objects.js. Lava pools always have a kicker before them.
// The levels are built with a small track builder that keeps the running x, so contraptions and
// coins sit exactly where the pieces are.

import { jumpGate, withExtras } from './gates.js';

function track() {
  const t = {
    pieces: [], objects: [], coins: [], checkpoints: [], x: 0, y: 0, run: 0, fl: 0,
    add(...ps) {
      for (const p of ps) {
        t.pieces.push(p); t.x += p.len ?? 4; t.fl = p.type === 'flat' ? t.fl + p.len : 0; t.run = p.type === 'flat' || p.type === 'bumps' || p.type === 'hill' ? t.run + p.len : 0;
        t.y += p.type === 'kicker' || p.type === 'slope' || p.type === 'steps' || p.type === 'gap' ? (p.rise ?? 0) : p.type === 'landing' ? -p.drop : 0;
      }
      return t;
    },
    flat(len) { return t.add({ type: 'flat', len }); },
    obj(o) { t.objects.push(o); return t; },
    coin(dx, h) { t.coins.push({ x: Math.round(t.x + dx), h }); return t; },
    row(dx, len, count, h) { t.coins.push({ row: { x: Math.round(t.x + dx), len, count, h } }); return t; },
    cp(dx = 0) { t.checkpoints.push(Math.round(t.x + dx)); return t; },
    // kicker + lava pool + landing; coins arc over the pool (`hi` = high, risky line)
    lava(rise, len, { depth, hi = 0, boost = 0 } = {}) {
      const kl = rise > 2.8 ? 12 : rise > 1.6 ? 10 : 8;
      if (boost) t.obj({ type: 'boost', len: boost, accel: 16, maxSpeed: 32, x: t.x - 4 - boost });
      t.add({ type: 'kicker', len: kl, rise });
      const at = t.x;
      t.add(depth ? { type: 'lava', len, depth } : { type: 'lava', len }, { type: 'landing', len: Math.round(12 + rise * 3), drop: rise });
      if (hi) { t.coins.push({ x: Math.round(at + len / 2 - 3), h: hi - 0.6 }, { x: Math.round(at + len / 2), h: hi }, { x: Math.round(at + len / 2 + 3), h: hi - 0.6 }); }
      return t;
    },
    // lift in a pit; the car rides up `rise` m and drives off
    lift(rise, w = 6, o = {}) {
      if (t.run < 40) { const n = 40 - t.run; t.add({ type: 'bumps', len: Math.round(n * 0.5), height: 0.3, count: Math.round(n / 8) }).flat(n - Math.round(n * 0.5)); } // room to slow down before the pit
      t.obj({ type: 'elevator', x: t.x, w, ...o }).add({ type: 'gap', len: w, rise });
      return t;
    },
    // launch button: slab in a 6.5 m pit in front of a wall (rise 4 with default speed, 3 with speed 10)
    piston(rise = 4) {
      if (t.run < 40) t.flat(40 - t.run); // the bot needs a straight to slow down on
      t.obj({ type: 'piston', x: t.x, ...(rise === 3 ? { speed: 10 } : {}) }).add({ type: 'gap', len: 6.5, rise });
      return t;
    },
    // drawbridge over a level pit, the button `back` m before it (on the flat run before the pit)
    draw(len, { back = 28, time = 1.2, open = 0 } = {}) {
      if (t.fl < len + 6) t.flat(len + 6 - t.fl); // the retracted plate lies on the flat before the pit
      t.obj({ type: 'drawbridge', x: t.x, len, button: t.x - Math.min(back, t.fl - 3), time, open }).add({ type: 'gap', len });
      return t;
    },
    // ferry over a level pit: a platform of w m that glides dx m (pit = w + dx)
    ferry(w, dx, period = 7, phase = 0) {
      t.obj({ type: 'platform', w, y: t.y, dx, period, phase, x: t.x }).add({ type: 'gap', len: w + dx });
      return t;
    },
    // lift-platform in a pit whose far side is `rise` higher
    rise(len, rise, period = 7, phase = 0.5) {
      t.obj({ type: 'platform', w: len, y: t.y, dy: rise, period, phase, x: t.x }).add({ type: 'gap', len, rise });
      return t;
    },
    // engine gate: flat run-up, kicker and pit; its sign sits at the start of the run-up
    gate(level) {
      const g = jumpGate(level, { surface: 'rock' });
      t.obj(g.gate(t.x));
      t.coin(140 + g.gap / 2, 6.5); // high over the pit
      t.add(...g.pieces);
      return t;
    },
    done(def) { return { start: { x: 0, y: 0 }, surface: 'rock', ...def, pieces: t.pieces, objects: t.objects, coins: t.coins, checkpoints: t.checkpoints }; },
  };
  return t;
}

const lv1 = () => {
  const t = track();
  t.flat(40).add({ type: 'hill', len: 30, height: 1.5 }).row(-40, 40, 5, 1).flat(20);
  t.lava(1.2, 5, { hi: 3 }).flat(20);
  t.add({ type: 'bumps', len: 24, height: 0.25, count: 6 }).flat(14);
  t.lava(1.5, 8, { hi: 3.2 }).flat(26).cp(-13);
  t.row(0, 18, 4, 1).flat(30);
  t.lift(4).coin(-3, 4.5).flat(30);
  t.lava(1.5, 7, { depth: 2, hi: 3.2 }).flat(14);
  t.lava(1.5, 10, { hi: 3.6 }).flat(30);
  t.row(0, 20, 4, 1).flat(30).add({ type: 'hill', len: 40, height: -1.5 }).flat(20);
  t.draw(12, { back: 28 }).coin(-6, 2).flat(30);
  t.row(0, 20, 4, 1).add({ type: 'bumps', len: 30, height: 0.3, count: 7 }).flat(20);
  t.add({ type: 'hill', len: 40, height: 2 }).flat(80);
  return t.done({ id: '6-1', name: 'Πρώτη λάβα', killY: -25 });
};

const lv2 = () => {
  const t = track();
  t.flat(40).add({ type: 'hill', len: 30, height: 2 }).flat(20);
  t.obj({ type: 'bridge', len: 14, x: t.x }).add({ type: 'gap', len: 14 }).row(-14, 14, 4, 1.2).flat(25);
  t.lava(1.8, 9, { hi: 3.4 }).flat(20);
  t.draw(20, { back: 30, time: 1.6, open: 4.5 }).row(-8, 16, 4, 1.2).flat(14);
  t.obj({ type: 'bridge', len: 24, delay: 0.5, x: t.x }).add({ type: 'gap', len: 24 }).row(-24, 24, 5, 1.2).flat(25).cp();
  t.add({ type: 'hill', len: 36, height: 3 }).flat(14);
  t.lava(2.2, 12, { hi: 4 }).flat(14);
  t.piston(4).flat(24);
  t.obj({ type: 'bridge', len: 18, delay: 0.35, x: t.x }).add({ type: 'gap', len: 18 }).flat(8);
  t.obj({ type: 'bridge', len: 18, delay: 0.3, x: t.x }).add({ type: 'gap', len: 18 }).row(-40, 36, 6, 1.2).flat(25);
  t.draw(26, { back: 30, time: 2, open: 4.5 }).row(-10, 20, 4, 1.2).flat(14);
  t.lava(2, 10, { depth: 2.2, hi: 3.8 }).flat(20);
  t.lift(5).coin(-3, 5).flat(12);
  t.obj({ type: 'bridge', len: 30, delay: 0.3, x: t.x }).add({ type: 'gap', len: 30 }).row(-30, 30, 6, 1.2).flat(25);
  t.add({ type: 'bumps', len: 30, height: 0.35, count: 8 }).flat(80);
  return t.done({ id: '6-2', name: 'Γέφυρες φωτιάς', killY: -30 });
};

const lv3 = () => {
  const t = track();
  t.obj({ type: 'boost', len: 14, accel: 14, maxSpeed: 30, x: 30 });
  t.flat(50).lava(1.8, 16, { hi: 4.5 }).flat(24).row(-20, 18, 4, 1);
  t.obj({ type: 'spring', speed: 10, x: t.x }).add({ type: 'gap', len: 8, rise: 3 }).coin(-4, 5.5).flat(30);
  t.piston(4).coin(-3, 5).flat(30);
  t.add({ type: 'steps', len: 24, rise: 3.6, count: 14 }).flat(20).row(-20, 20, 4, 1);
  t.gate(4).flat(30);
  t.lava(2.4, 10, { hi: 4.4 }).flat(14);
  t.obj({ type: 'spring', speed: 11, x: t.x }).add({ type: 'gap', len: 8, rise: 3 }).coin(-4, 6).flat(26);
  t.lift(7, 7).coin(-3, 5).flat(24);
  t.cp(-53); // before the lift: past the boost pad there is no run-up left for the pool
  t.lava(1.8, 26, { hi: 5, boost: 18 }).flat(24);
  t.add({ type: 'steps', len: 24, rise: -3.6, count: 14 }).flat(20);
  t.add({ type: 'bumps', len: 30, height: 0.35, count: 8 }).flat(30);
  t.add({ type: 'hill', len: 40, height: 3 }).flat(80);
  return t.done({ id: '6-3', name: 'Ατμοί και ελατήρια', killY: -30 });
};

const lv4 = () => {
  const t = track();
  t.flat(40).add({ type: 'hill', len: 30, height: 2 }).flat(30);
  t.add({ type: 'loop', radius: 3.5 }).row(-2, 10, 3, 1.5).flat(25);
  t.lava(2, 12, { hi: 4 }).flat(18);
  t.lift(6).coin(-3, 5.5).flat(14);
  t.add({ type: 'loop', radius: 4 }).flat(14);
  t.lava(2.4, 14, { depth: 2, hi: 4.4 }).flat(12);
  t.add({ type: 'loop', radius: 4.5 }).flat(20);
  t.piston(4).coin(-3, 5.5).flat(24);
  t.add({ type: 'hill', len: 40, height: 3.5 }).flat(16);
  t.lava(2.4, 12, { hi: 4.2 }).flat(8);
  t.add({ type: 'loop', radius: 3.5 }).flat(8);
  t.lava(2.4, 14, { hi: 4.4 }).flat(24).cp(-12);
  t.lift(8, 7, { speed: 3 }).coin(-3, 6).flat(30);
  t.draw(14, { back: 28, time: 1.6, open: 4 }).flat(20);
  t.add({ type: 'bumps', len: 30, height: 0.35, count: 8 }).flat(20);
  t.add({ type: 'kicker', len: 12, rise: 3.2 }).add({ type: 'gap', len: 20, rise: -3 }).coin(-8, 7).add({ type: 'landing', len: 24, drop: 5 }).row(8, 30, 5, 1.2).flat(80);
  return t.done({ id: '6-4', name: 'Ο κρατήρας', killY: -30 });
};

const lv5 = () => {
  const t = track();
  t.obj({ type: 'seesaw', len: 12, height: 1.2, x: 40 });
  t.flat(40).coin(8, 3.4).flat(40).lava(2, 14, { hi: 4.4 }).flat(18);
  t.piston(3).coin(-3, 4).flat(26);
  t.obj({ type: 'seesaw', len: 12, height: 1.5, x: t.x }).flat(40).coin(-24, 3.4);
  t.lava(2.4, 16, { depth: 2.2, hi: 4.6 }).flat(14).cp(-6);
  t.obj({ type: 'seesaw', len: 14, height: 1.5, x: t.x }).flat(40).coin(-26, 3.4);
  t.add({ type: 'hill', len: 40, height: 3 }).flat(16);
  t.lava(2.4, 15, { hi: 4.4 }).flat(10);
  t.obj({ type: 'seesaw', len: 10, height: 1, x: t.x }).flat(18).obj({ type: 'seesaw', len: 12, height: 1.4, x: t.x }).flat(30).coin(-8, 3.4);
  t.piston(4).coin(-3, 5.5).flat(24);
  t.draw(14, { back: 28, time: 1.6, open: 4 }).coin(-7, 2).flat(24);
  t.add({ type: 'bumps', len: 30, height: 0.4, count: 8 }).flat(40);
  t.lava(2.4, 18, { depth: 2.4, hi: 5 }).flat(80);
  return t.done({ id: '6-5', name: 'Τραμπάλες και λάβα', killY: -30 });
};

const lv6 = () => {
  const t = track();
  t.flat(40).ferry(11, 3, 6).row(-14, 12, 3, 1.2).flat(20);
  t.add({ type: 'hill', len: 30, height: 2 }).flat(14);
  t.lava(2.2, 13, { hi: 4 }).flat(14);
  t.rise(22, 1, 7).row(-22, 20, 4, 1.2).flat(14).cp();
  t.gate(5).flat(20);
  t.draw(24, { back: 30, time: 2, open: 5 }).row(-10, 20, 4, 1.2).flat(14);
  t.lava(2.4, 15, { depth: 2, hi: 4.6 }).flat(16);
  t.lift(6).coin(-3, 5.5).flat(14);
  t.ferry(27, 3, 8, 0.5).row(-30, 28, 5, 1.2).flat(20);
  t.rise(22, 1, 8).flat(40);
  t.lava(2.4, 15, { hi: 4.6 }).flat(20);
  t.add({ type: 'bumps', len: 30, height: 0.35, count: 8 }).flat(80);
  return t.done({ id: '6-6', name: 'Ιπτάμενες πέτρες', killY: -30 });
};

const lv7 = () => {
  const t = track();
  t.obj({ type: 'boost', len: 14, accel: 14, maxSpeed: 30, x: 30 });
  t.flat(50).lava(2.4, 16, { hi: 4.6 }).flat(16);
  t.add({ type: 'loop', radius: 4 }).flat(16);
  t.draw(20, { back: 28, time: 1.8, open: 4.5 }).row(-10, 20, 4, 1.2).flat(40);
  t.lava(2.4, 14, { depth: 2, hi: 4.4 }).flat(8);
  t.lava(2.4, 14, { hi: 4.4 }).flat(16);
  t.lift(7, 7).coin(-3, 6).flat(16);
  t.piston(4).coin(-3, 5.5).flat(14);
  t.obj({ type: 'bridge', len: 20, delay: 0.4, x: t.x }).add({ type: 'gap', len: 20 }).row(-20, 20, 4, 1.2).flat(14);
  t.obj({ type: 'seesaw', len: 12, height: 1.5, x: t.x }).flat(30).coin(-22, 3.5);
  t.flat(20).cp(-8);
  t.add({ type: 'steps', len: 20, rise: 3, count: 12 }).flat(14);
  t.rise(24, 1, 7).row(-24, 22, 4, 1.2).flat(14);
  t.add({ type: 'loop', radius: 4.5 }).flat(24);
  t.lava(3, 20, { depth: 2.5, hi: 5.2 }).flat(14);
  t.draw(26, { back: 32, time: 2, open: 5 }).row(-10, 22, 4, 1.2).flat(14);
  t.piston(3).coin(-3, 4.5).flat(20);
  t.add({ type: 'bumps', len: 30, height: 0.4, count: 8 }).flat(20);
  t.obj({ type: 'boost', len: 18, accel: 16, maxSpeed: 34, x: t.x - 6 });
  t.add({ type: 'kicker', len: 12, rise: 3 }).add({ type: 'gap', len: 36, rise: -2 }).coin(-16, 7).add({ type: 'landing', len: 24, drop: 5 }).row(8, 40, 6, 1).flat(80);
  return t.done({ id: '6-7', name: 'Δρόμος της φωτιάς', killY: -35 });
};

const lv8 = () => {
  const t = track();
  t.flat(40).add({ type: 'hill', len: 30, height: 2 }).flat(14);
  t.add({ type: 'loop', radius: 4 }).flat(18);
  t.lava(2.2, 12, { hi: 4.2 }).flat(10);
  t.lava(2.4, 14, { hi: 4.4 }).flat(10);
  t.lava(2.6, 16, { depth: 2, hi: 4.8 }).flat(14);
  t.lift(6).cp(-16).coin(-3, 5.5).flat(14);
  t.draw(22, { back: 30, time: 2, open: 4.5 }).row(-10, 20, 4, 1.2).flat(12);
  t.piston(4).coin(-3, 5.5).flat(18);
  t.obj({ type: 'bridge', len: 22, delay: 0.4, x: t.x }).add({ type: 'gap', len: 22 }).row(-22, 22, 4, 1.2).flat(10);
  t.obj({ type: 'seesaw', len: 12, height: 1.3, x: t.x }).flat(14).obj({ type: 'seesaw', len: 12, height: 1.6, x: t.x }).flat(24).coin(-20, 3.5).coin(-6, 3.5);
  t.add({ type: 'slope', len: 60, rise: 12 }).flat(8);
  t.rise(26, 1, 8).row(-26, 24, 4, 1.2).flat(14);
  t.lift(6).coin(-3, 5.5).flat(14);
  t.add({ type: 'loop', radius: 4.5 }).flat(20);
  t.lava(3, 22, { depth: 2.5, hi: 5.4, boost: 16 }).flat(14);
  t.draw(18, { back: 30, time: 1.6, open: 3.8 }).row(-8, 16, 3, 1.2).flat(12);
  t.piston(3).coin(-3, 4.5).flat(18);
  t.add({ type: 'steps', len: 30, rise: 4.5, count: 20 }).flat(14);
  t.gate(5).flat(16).cp(-22);
  t.add({ type: 'loop', radius: 5 }).flat(20);
  t.lava(2.6, 18, { depth: 2.5, hi: 5 }).flat(20);
  t.obj({ type: 'boost', len: 22, accel: 18, maxSpeed: 38, x: t.x });
  t.flat(40).add({ type: 'kicker', len: 14, rise: 3.5 }).add({ type: 'gap', len: 40, rise: -4 }).coin(-20, 7).coin(-14, 7.5).add({ type: 'landing', len: 44, drop: 8 }).row(10, 50, 8, 1).flat(70);
  return t.done({ id: '6-8', name: 'Το Μεγάλο Ηφαίστειο', killY: -35 });
};

const RAW = [lv1(), lv2(), lv3(), lv4(), lv5(), lv6(), lv7(), lv8()];

// Big climbs that need an upgrade (levels/gates.js), inserted before each level's final straight:
// level id → [need, level, surface?].
const CLIMBS = {
  '6-2': ['grip', 4, 'glass'],
  '6-5': ['grip', 5, 'glass'],
  '6-7': ['grip', 5, 'glass'],
};
// Cliffs that need the suspension upgrade: level.
const CLIFFS = {
  '6-1': 4,
  '6-4': 5,
  '6-8': 5,
};
// Rope bridges (levels/gates.js withRope): level id → [x, length].
const ROPES = {
  '6-3': [834.5, 30],
  '6-5': [604, 34],
  '6-6': [786.1, 36],
  '6-8': [1324.1, 40],
};
// Bridges that are down only while their plate is pressed, and springs in front of walls: level id → [x, …].
const HOLDS = {
  '6-1': [341],
  '6-4': [424.5],
  '6-8': [1102.1],
};
const SPRINGS = {
  '6-3': [186.5],
  '6-6': [548.1],
  '6-8': [633.5],
};
export const WORLD6 = RAW.map(l => withExtras(l, { climbs: CLIMBS, cliffs: CLIFFS, ropes: ROPES, holds: HOLDS, springs: SPRINGS }));
