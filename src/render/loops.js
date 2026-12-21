// 360° loops as built structures: a ring of trusswork or blocks on legs, in the style of the world.
// The half the car climbs stands behind it, the half it passes on the way in stands in front, so
// the ring reads as a spiral it drives through.

import { groundAt } from '../game/terrain.js';
import { bayer, hexRgb, mixRgb, mod, pixelCanvas, rect } from './pixels.js';
import { hash } from './hash.js';

const PX = 16;
const BAND = 15;          // ring thickness (px)
const BAY = 18;           // length of one truss bay or block along the ring (px)

// ride: the running surface · body: [dark, mid, light] · kind: 'truss' (see-through) or 'block'
// leg: colour of the legs behind (none = the ring stands on its own) · lamp: a light per bay
// crack: glowing seams between the blocks
const STYLES = {
  country: { kind: 'truss', ride: '#e8c890', body: ['#6a4426', '#a06a38', '#c89458'], leg: '#7c5838' },
  desert: { kind: 'block', ride: '#fbe8b4', body: ['#a8683c', '#cc8c54', '#e8b478'] },
  snow: { kind: 'block', ride: '#ffffff', body: ['#5c9ccc', '#8cc8ec', '#d0f0ff'] },
  city: { kind: 'truss', ride: '#d8dce8', body: ['#6c2838', '#a83c48', '#d86a68'], leg: '#4c5878', lamp: '#ffe2a0' },
  moon: { kind: 'truss', ride: '#e8f4ff', body: ['#5c6488', '#98a0c0', '#e0e4f4'], leg: '#5a5480', lamp: '#7ae8ff' },
  volcano: { kind: 'block', ride: '#b8a49c', body: ['#241a1e', '#443438', '#6c5654'], crack: '#ff7a28' },
};

// Distance from a point to the segment a–b, all in ring coordinates (s along, d across).
function segment(s, d, s0, d0, s1, d1) {
  const vx = s1 - s0, vy = d1 - d0, t = Math.max(0, Math.min(1, ((s - s0) * vx + (d - d0) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(s - s0 - t * vx, d - d0 - t * vy);
}

// The whole ring as one canvas, its centre in the middle. r: riding radius in px.
function buildRing(r, style, sunDir) {
  const R = r + BAND, size = 2 * R + 2, c = size / 2, bays = Math.round(2 * Math.PI * (r + BAND / 2) / BAY);
  const [dark, mid, light] = style.body.map(hexRgb), ride = hexRgb(style.ride), edge = mixRgb(dark, [0, 0, 0], 0.4);
  const lamp = style.lamp && hexRgb(style.lamp), crack = style.crack && hexRgb(style.crack);
  return pixelCanvas(size, size, (px, py) => {
    const x = px + 0.5 - c, y = py + 0.5 - c, dist = Math.hypot(x, y), d = dist - r;
    if (d < 0 || d >= BAND) return null;
    const turn = mod(Math.atan2(y, x) / (2 * Math.PI) + 0.5 / bays, 1) * bays, bay = Math.floor(turn), s = (turn - bay) * BAY;
    // Light from above on the sun's side; the inside of the ring faces the other way.
    const facing = (x * sunDir * 0.5 - y * 0.85) / dist, bright = d > BAND / 2 ? facing : -facing * 0.6;
    const tone = v => (v + (bayer(px, py) - 0.5) * 0.5 > 0.35 ? light : v + (bayer(px, py) - 0.5) * 0.5 < -0.35 ? dark : mid);
    if (d < 2) return d < 1 || (s > 1 && s < BAY - 1) ? ride : mixRgb(ride, dark, 0.45);
    if (d < 3) return edge;
    if (style.kind === 'truss') {
      if (d >= BAND - 1) return edge;
      if (d >= BAND - 3) return tone(bright);                                  // outer rail
      const joint = Math.min(s, BAY - s);
      if (lamp && joint < 1.6 && Math.abs(d - 7.5) < 1.6) return bay % 2 ? lamp : mid;
      if (joint < 1.3) return tone(-s * sunDir * 0.1);                         // post
      const brace = bay % 2 ? segment(s, d, 0, 3, BAY, BAND - 3) : segment(s, d, 0, BAND - 3, BAY, 3);
      return brace < 0.9 ? mid : null;
    }
    // Blocks: two courses, joints staggered.
    const outer = d > 9, u = mod(s + (outer ? BAY / 2 : 0), BAY), block = bay * 2 + (outer ? 1 : 0) + (outer && s >= BAY / 2 ? 2 : 0);
    if (d >= BAND - 1) return edge;
    if (u < 1.1 || (d >= 8.5 && d < 9.5)) return crack && hash(block * 7 + 3) > 0.35 ? (hash(px * 31 + py * 17) > 0.7 ? [255, 208, 96] : crack) : edge;
    const own = (hash(block * 13 + 5) - 0.5) * 0.7;
    if (hash(px * 71 + py * 1009) > 0.94) return dark;
    return tone(bright * 0.7 + own + (u < 2.2 || (outer ? d > BAND - 2.5 : d < 4) ? 0.35 : 0));
  });
}

const rings = new Map();
function ringOf(r, scene, sunDir) {
  const key = `${r}${scene}`;
  if (!rings.has(key)) rings.set(key, buildRing(r, STYLES[scene] ?? STYLES.country, sunDir));
  return rings.get(key);
}

// Leg of a truss ring: a tapering post with a light edge and a foot, from (x0, y0) down to (x1, y1).
function drawLeg(ctx, x0, y0, x1, y1, color) {
  for (let y = y0; y <= y1; y++) {
    const x = Math.round(x0 + (x1 - x0) * (y - y0) / Math.max(1, y1 - y0));
    rect(ctx, '#00000060', x + 2, y); rect(ctx, color, x - 1, y, 3, 1);
  }
  rect(ctx, color, x1 - 4, y1 - 2, 9, 3);
}

// front = false: legs and the far half, drawn before the ground, which hides their feet.
// front = true: the near half, drawn after the car; `tops` keeps it out of the ground.
export function drawLoops(ctx, run, pal, view, front, tops = null) {
  const style = STYLES[pal.scene] ?? STYLES.country, sunDir = (pal.sun?.x ?? 0) < view.W / 2 ? -1 : 1;
  for (const l of run.terrain.loops) {
    const r = Math.round(l.r * PX), cx = view.sx(l.x), cy = view.sy(l.y), R = r + BAND + 1;
    if (cx + 2 * R < 0 || cx - 2 * R > view.W || cy + 2 * R < 0 || cy - R > view.H) continue;
    const img = ringOf(r, pal.scene, sunDir);
    if (!front) {
      if (style.leg) for (const side of [-1, 1]) for (const [a, out] of [[0.75, 0.32], [-0.1, 0.62]]) {
        const x = Math.cos(a) * (r + BAND - 2) * side, foot = l.x + (x / PX) + side * l.r * out, ground = groundAt(run.terrain, foot).y;
        if (ground > -Infinity) drawLeg(ctx, Math.round(cx + x), Math.round(cy + Math.sin(a) * (r + BAND - 2)), view.sx(foot), view.sy(ground), style.leg);
      }
      ctx.drawImage(img, R, 0, R, 2 * R, cx, cy - R, R, 2 * R);
      continue;
    }
    const low = Math.round(r * 0.7);                       // from here down the ground may cut in
    ctx.drawImage(img, 0, 0, R, R + low, cx - R, cy - R, R, R + low);
    for (let i = 0; i < R; i++) {
      const c = cx - R + i;
      if (c < 0 || c >= view.W) continue;
      const h = Math.min(R - low, tops[c] + 1 - (cy + low));
      if (h > 0) ctx.drawImage(img, i, R + low, 1, h, c, cy + low, 1, h);
    }
  }
}
