// Builds terrain polylines from a list of pieces, drawn left → right.
//
//   { start: { x, y }, killY, pieces: [
//       { type: 'flat',    len },
//       { type: 'slope',   len, rise },            straight line (rise < 0 = down)
//       { type: 'hill',    len, height },          smooth bump (height < 0 = dip)
//       { type: 'kicker',  len, rise },            jump ramp, gets steeper towards the lip
//       { type: 'landing', len, drop },            down slope, steep first then flat
//       { type: 'bumps',   len, height, count },
//       { type: 'gap',     len, rise = 0 },        pit; ground continues len further on
//       { type: 'steps',   len, rise, count },     stairs with vertical risers (rise < 0 = down)
//       { type: 'drop',    height },               vertical cliff down
//       { type: 'loop',    radius, len = 4 },      360° loop; ground continues straight under it
//       { type: 'lava',    len, depth = 1.5 },     pool sunk into the ground; touching it = explosion
//   ], surface }
//
// Every piece may set `surface` (see surfaces.js; default: the level's `surface`,
// else grass). Each point carries the surface `s` of the segment that ends there.
//
// Pits get vertical walls. At the two ends, outside [startX, endX], the ground curves up into a hill
// too steep for any car to climb, with a wall on top (far above the screen) so the level is closed.
// Output polylines carry a `kind`: 'ground' (filled, used by groundAt) or
// 'loop' (an arc to stroke; `category` says which collision layer it is on).

import { GROUND, LOOP_A, LOOP_B } from './layers.js';
import { DEFAULT_SURFACE, surfaceOpts } from './surfaces.js';

const STEP = 0.5; // m between points on curved pieces
const END_HILL = { radius: 5, angle: 72 * Math.PI / 180, height: 40, wall: 120, friction: 0.2 };   // m; loose ground, steeper than atan(best grip) ≈ 60°

// End hill as [distance outwards, height] pairs: an arc from level ground to the full angle, then straight.
const HILL = (() => {
  const { radius: r, angle, height } = END_HILL, n = 12;
  const pts = Array.from({ length: n }, (_, i) => { const a = angle * (i + 1) / n; return [r * Math.sin(a), r * (1 - Math.cos(a))]; });
  const [d, h] = pts[n - 1];
  pts.push([d + (height - h) / Math.tan(angle), height]);
  return pts;
})();

export function buildTerrain(def) {
  const killY = def.killY ?? def.start.y - 30;
  const bottom = killY - 5;
  const polylines = [];
  const loops = [];
  let x = def.start.x, y = def.start.y;
  let surface = def.surface ?? DEFAULT_SURFACE;
  const P = (px, py, s = surface) => ({ x: px, y: py, s });
  const loose = p => Object.assign(p, { friction: END_HILL.friction });   // the segment ending at p is part of an end hill
  const newLine = (...pts) => Object.assign(pts, { kind: 'ground', category: GROUND });
  const x0 = x, y0 = y, s0 = def.pieces[0]?.surface ?? surface, far = HILL[HILL.length - 1][0];
  let line = newLine(P(x0 - far, y0 + END_HILL.height + END_HILL.wall, s0), ...HILL.map(([d, h]) => loose(P(x0 - d, y0 + h, s0))).reverse(), loose(P(x0, y0, s0)));

  const curve = (len, fn) => {
    const n = Math.max(1, Math.ceil(len / STEP));
    const x0 = x, y0 = y;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      line.push(P(x0 + len * t, y0 + fn(t)));
    }
    x = x0 + len; y = line[line.length - 1].y;
  };

  for (const p of def.pieces) {
    surface = p.surface ?? def.surface ?? DEFAULT_SURFACE;
    switch (p.type) {
      case 'flat': curve(p.len, () => 0); break;
      case 'slope': curve(p.len, t => p.rise * t); break;
      case 'hill': curve(p.len, t => p.height * 0.5 * (1 - Math.cos(2 * Math.PI * t))); break;
      case 'kicker': curve(p.len, t => p.rise * (1 - Math.cos(0.5 * Math.PI * t))); break;
      case 'landing': curve(p.len, t => -p.drop * Math.sin(0.5 * Math.PI * t)); break;
      case 'bumps': {
        const count = p.count ?? 4;
        curve(p.len, t => p.height * 0.5 * (1 - Math.cos(2 * Math.PI * count * t)));
        break;
      }
      case 'steps': {
        if (Math.abs(p.rise / p.count) > 0.3 + 1e-9) throw new Error('steps: riser higher than 0.3 m');
        const tread = p.len / p.count, x0 = x, y0 = y;
        for (let i = 0; i < p.count; i++) {
          line.push(P(x0 + tread * i, y0 + p.rise * (i + 1) / p.count));
          line.push(P(x0 + tread * (i + 1), y0 + p.rise * (i + 1) / p.count));
        }
        x = x0 + p.len; y = y0 + p.rise;
        break;
      }
      case 'loop': {
        // Circle whose bottom touches the ground at x, drawn counter-clockwise
        // so its free side faces the centre.
        const r = p.radius, n = 2 * Math.ceil(Math.PI * r / 0.4);
        const pt = i => {
          const a = -Math.PI / 2 + 2 * Math.PI * i / n;
          return P(x + r * Math.cos(a), y + r + r * Math.sin(a));
        };
        // The halves overlap by ~0.5 rad around the top, so both wheels always
        // have an arc under them while Run switches the car from A to B.
        const ov = Math.ceil(0.5 / (2 * Math.PI / n));
        const arc = (from, to, category) => {
          const pts = [];
          for (let i = from; i <= to; i++) pts.push(pt(i));
          return Object.assign(pts, { kind: 'loop', category });
        };
        polylines.push(arc(0, n / 2 + ov, LOOP_A), arc(n / 2 - ov, n, LOOP_B));
        loops.push({ x, y: y + r, r });
        curve(p.len ?? 4, () => 0);
        break;
      }
      case 'gap':
        line.push(P(x, bottom));
        polylines.push(line);
        x += p.len; y += p.rise ?? 0;
        line = newLine(P(x, bottom), P(x, y));
        break;
      case 'drop':
        y -= p.height;
        line.push(P(x, y));
        break;
      case 'lava': {
        const d = p.depth ?? 1.5;
        line.push(P(x, y - d, 'rock'), P(x + p.len, y - d, 'lava'), P(x + p.len, y, 'rock'));
        x += p.len;
        break;
      }
      default: throw new Error(`Unknown terrain piece: ${p.type}`);
    }
  }
  for (const [d, h] of HILL) line.push(loose(P(x + d, y + h)));
  line.push(P(x + far, y + END_HILL.height + END_HILL.wall));
  polylines.push(line);

  return { polylines, loops, killY, startX: x0, endX: x, left: x0 - far, right: x + far };
}

// Each segment gets the friction and name of the surface at its end point.
export function addTerrainToWorld(world, terrain, opts = {}) {
  for (const line of terrain.polylines) {
    world.addPolyline(line, { ...opts, category: line.category, each: (p, q) => ({ ...surfaceOpts(q.s), ...(q.friction && { friction: q.friction }) }) });
  }
}

// Ground segments by the metre of track they pass over, in drawing order: tracks are thousands of segments
// long, and the bot and the renderer ask for the ground many times per step. Built once per terrain.
const CELL = 1; // m
const indexes = new WeakMap();
function segmentsAt(terrain, x) {
  let cells = indexes.get(terrain);
  if (!cells) {
    indexes.set(terrain, cells = new Map());
    for (const line of terrain.polylines) {
      if (line.kind === 'loop') continue;
      for (let i = 0; i + 1 < line.length; i++) {
        const a = line[i], b = line[i + 1];
        if (b.x <= a.x) continue;
        for (let c = Math.floor(a.x / CELL); c <= Math.floor(b.x / CELL); c++) {
          if (!cells.has(c)) cells.set(c, []);
          cells.get(c).push([a, b]);
        }
      }
    }
  }
  return cells.get(Math.floor(x / CELL)) ?? [];
}

// Height of the highest ground surface at x (ignores walls), or -Infinity over a pit.
export function groundAt(terrain, x) {
  let best = -Infinity, slope = 0;
  for (const [a, b] of segmentsAt(terrain, x)) {
    if (x < a.x || x > b.x) continue;
    const k = (b.y - a.y) / (b.x - a.x);
    const yy = a.y + k * (x - a.x);
    if (yy > best) { best = yy; slope = k; }
  }
  return { y: best, angle: Math.atan(slope) };
}

// Like groundAt().y, but over a pit it returns the higher of the two edges
// (used to place coins that float above a gap).
export function surfaceAt(terrain, x) {
  const y = groundAt(terrain, x).y;
  if (y > -Infinity) return y;
  let left = -Infinity, right = -Infinity;
  for (let d = 0.25; d < 200 && (left === -Infinity || right === -Infinity); d += 0.25) {
    if (left === -Infinity) left = groundAt(terrain, x - d).y;
    if (right === -Infinity) right = groundAt(terrain, x + d).y;
  }
  return Math.max(left, right);
}

// Level coin definitions → absolute positions { x, y, h }.
//   { x, h }                            one coin h metres above the ground
//   { row: { x, len, count, h } }       evenly spaced coins, each h above the ground below it
export function resolveCoins(terrain, defs = []) {
  const out = [];
  const add = (x, h) => out.push({ x, y: surfaceAt(terrain, x) + h, h });
  for (const d of defs) {
    if (d.row) {
      const { x, len, count, h } = d.row;
      for (let i = 0; i < count; i++) add(x + (count > 1 ? len * i / (count - 1) : 0), h);
    } else add(d.x, d.h);
  }
  return out;
}
