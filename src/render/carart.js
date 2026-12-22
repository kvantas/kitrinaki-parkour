// The pictures of the cars: bodies, wheels and drivers, painted pixel by pixel from shapes.
// Coordinates are px from the car's origin (its centre of mass), x forward, y down, 16 px per metre.
// The shapes follow the physics bodies in cars/specs.js; roof racks, wings, bumpers and the like
// stick out a little and are decoration only.

import { makeCanvas } from './sprites.js';
import { bayer, css, hexRgb, mixRgb, mod } from './pixels.js';
import { hash } from './hash.js';

export const FRAME = { w: 80, h: 56, x: 40, y: 34 };   // canvas of a body and the origin inside it

const INK = '#17131f', CHROME = ['#4c5468', '#8c96ac', '#c4ccdc', '#f4f8ff'], RUBBER = ['#17131f', '#282630', '#3e3c48', '#5c5a68'];
const GLASS = ['#24507c', '#3c80b4', '#68b0dc', '#a4dcf4', '#eefaff'], GOLD = ['#7a5418', '#b08428', '#dcb448', '#fce890'];

// Seven tones of a paint, dark to light. Shadows drift to violet (yellows to orange, or they turn
// muddy), highlights towards sunlight.
export function ramp(color) {
  const c = hexRgb(color), k = f => c.map(v => Math.round(v * f)), yellow = c[0] > c[2] * 1.4 && c[1] > c[2] * 1.3 && c[0] >= c[1];
  const [far, mid, close] = yellow ? [[96, 36, 32], [184, 84, 36], [226, 140, 44]] : [[44, 24, 76], [60, 36, 100], [80, 52, 120]];
  const sun = c[0] > c[1] * 1.8 && c[0] > c[2] * 1.8 ? [255, 176, 110] : [255, 250, 220];   // red lights up to orange, not to pink
  return [mixRgb(k(0.3), far, 0.4), mixRgb(k(yellow ? 0.64 : 0.52), mid, yellow ? 0.45 : 0.26), mixRgb(k(yellow ? 0.88 : 0.74), close, yellow ? 0.34 : 0.15), mixRgb(k(yellow ? 0.97 : 0.9), close, yellow ? 0.1 : 0.06), c,
    mixRgb(c, sun, 0.45), mixRgb(mixRgb(c, sun, 0.5), [255, 255, 244], 0.6)].map(css);
}

// ── painting ──────────────────────────────────────────────
class Painter {
  constructor(w, h, ox, oy) { Object.assign(this, { w, h, ox, oy }); this.px = new Array(w * h).fill(null); }
  get(x, y) { const i = x + this.ox, j = y + this.oy; return i < 0 || j < 0 || i >= this.w || j >= this.h ? null : this.px[j * this.w + i]; }
  set(x, y, c) { const i = Math.floor(x) + this.ox, j = Math.floor(y) + this.oy; if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.px[j * this.w + i] = c; }
  each(f) { for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) f(i - this.ox, j - this.oy); }

  rect(c, x, y, w = 1, h = 1) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  line(c, x0, y0, x1, y1, thick = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) this.rect(c, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), thick, thick);
  }
  disc(c, cx, cy, r) { this.each((x, y) => { if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) this.set(x, y, typeof c === 'function' ? c(x, y) : c); }); }
  poly(c, pts) { this.each((x, y) => { if (inPoly(pts, x + 0.5, y + 0.5)) this.set(x, y, typeof c === 'function' ? c(x, y) : c); }); }

  // A painted body: `top` and `bottom` outlines and an optional `crease`, the line along the side that
  // catches the light. Faces that look up are light, the flank darkens below the crease.
  hull(tones, top, bottom, crease = null) {
    const x0 = Math.ceil(top[0][0]), x1 = Math.floor(top[top.length - 1][0]);
    for (let x = x0; x < x1; x++) {
      const yt = along(top, x + 0.5), yb = along(bottom, x + 0.5), yc = crease && along(crease, x + 0.5);
      for (let y = Math.round(yt); y < Math.round(yb); y++) {
        const d = y + 0.5 - yt, rest = yb - y - 0.5;
        let t = d < 1 ? 6 : d < 2.1 ? 5 : 4;
        if (yc !== null && y + 0.5 > yc) { const k = y + 0.5 - yc; t = k < 1 ? 5 : k < 2.2 ? 3 : 3 - (k - 2.2) / 3.5 + (bayer(x & 3, y & 3) - 0.5) * 0.6; }
        if (rest < 1) t = Math.min(t, 1); else if (rest < 2) t = Math.min(t, 2);
        if (x < x0 + 1 || x > x1 - 2) t -= 1;
        this.set(x, y, tones[Math.max(1, Math.min(6, Math.round(t)))]);
      }
    }
  }

  // Window: bright at the top where it mirrors the sky, dark inside below, with slanted reflections.
  glass(pts, glint = 0) {
    const ys = pts.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
    this.poly((x, y) => {
      const v = (y + 0.5 - y0) / (y1 - y0), u = mod(x + y - glint, 17);
      if (u < 2) return GLASS[4];
      if (u === 3) return GLASS[3];
      return GLASS[v < 0.22 ? 3 : v < 0.55 + (bayer(x & 3, y & 3) - 0.5) * 0.2 ? 2 : v < 0.88 ? 1 : 0];
    }, pts);
  }

  // Wheel houses: dark openings cut into the body with a lip that catches the light.
  arch(cx, cy, r, lip) {
    this.each((x, y) => {
      if (!this.get(x, y)) return;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d < r) this.set(x, y, d > r - 1.2 ? INK : '#221d2c'); else if (d < r + 1.3 && y < cy) this.set(x, y, lip[y < cy - r * 0.6 ? 1 : 0]);
    });
  }

  lamp(cx, cy, r, colors) { this.disc(CHROME[1], cx, cy, r + 0.7); this.disc(colors[0], cx, cy, r); this.set(cx, cy - 1, colors[1]); this.set(cx - 1, cy - 1, colors[1]); }

  // Dark rim round everything painted so far, softer towards the light.
  rim(dark, soft) {
    const edge = [];
    this.each((x, y) => {
      if (this.get(x, y)) return;
      if (this.get(x, y - 1) || this.get(x - 1, y) || this.get(x + 1, y)) edge.push([x, y, dark]); else if (this.get(x, y + 1)) edge.push([x, y, soft]);
    });
    for (const [x, y, c] of edge) this.set(x, y, c);
  }

  canvas() {
    const cv = makeCanvas(this.w, this.h), g = cv.getContext('2d', { willReadFrequently: true });   // read back by rotate.js
    this.px.forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect(i % this.w, Math.floor(i / this.w), 1, 1); } });
    return cv;
  }
}

function inPoly(p, x, y) {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit;
  return hit;
}
// Height of an outline (points from left to right) at x.
function along(pts, x) {
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, b] = [pts[i - 1], pts[i]]; return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * Math.max(0, x - a[0]) / (b[0] - a[0]); }
  return pts[pts.length - 1][1];
}

const HEAD = ['#fff0a8', '#ffffff'], TAIL = ['#e02c34', '#ff9a8c'], AMBER = ['#f49a30', '#ffd890'];

// ── the seven bodies ──────────────────────────────────────
// Each returns where the driver sits and where the lights are. t: the paint's tones, w: wheels [x, y, r].
const BODIES = {
  // A round little city car with a rack of luggage.
  kitrinaki(p, t, w) {
    p.hull(t, [[-23, 1], [-22, -3], [-19, -6], [-15, -8], [-12, -12], [-9, -14], [-3, -15.4], [4, -14.6], [8, -12], [11, -7], [16, -6.2], [20, -4], [22, -1], [23.5, 2]],
      [[-23, 3], [-21, 6], [21, 6], [23.5, 4]], [[-23, -2], [-10, -5], [10, -5], [23, -2]]);
    p.glass([[-4, -13.6], [-8, -13], [-11, -10], [-12.6, -6], [-4, -6]], -14);
    p.glass([[-2, -13.8], [4, -13], [7.4, -10.4], [9.6, -6], [-2, -6]], -9);
    p.rect(t[2], -3, -5, 1, 10); p.rect(t[5], -2, -5, 1, 1); p.line(t[2], 10, -5, 9, 4);         // door
    p.rect(CHROME[3], -1, -3, 3, 1); p.rect(CHROME[0], -1, -2, 3, 1);
    p.rect(CHROME[2], -8, 1, 17, 1); p.rect(CHROME[0], -8, 2, 17, 1); for (const x of [-6, 0, 6]) p.set(x, 1, CHROME[3]);   // trim
    p.line(t[2], 12, -6, 20, -3); p.line(t[2], -20, -4, -14, -7);                              // bonnet and boot lids
    p.arch(...w[0], [t[3], t[6]]); p.arch(...w[1], [t[3], t[6]]);
    p.lamp(20.5, -1.5, 2.2, HEAD); p.rect(AMBER[0], 21, 2, 2, 1);
    p.rect(TAIL[0], -22, -2, 2, 4); p.rect(TAIL[1], -22, -2, 1, 2);
    for (const x of [21, -25]) { p.rect(CHROME[2], x, 4, 5, 1); p.rect(CHROME[3], x + 1, 4, 2, 1); p.rect(CHROME[0], x, 5, 5, 1); }
    p.rect(CHROME[2], 9, -9, 2, 2); p.rect(CHROME[0], 9, -7, 1, 1);                              // mirror
    p.rim(t[0], t[1]);
    p.rect(CHROME[1], -10, -18, 14, 1); for (const x of [-9, -3, 2]) p.rect(CHROME[0], x, -17, 1, 1);   // rack
    p.rect('#7a4428', -8, -23, 8, 5); p.rect('#a86a3c', -8, -23, 8, 1); p.rect('#5a2e1c', -8, -19, 8, 1); p.rect('#e0b468', -6, -23, 1, 5); p.rect('#e0b468', -3, -23, 1, 5); p.rect(INK, -5, -24, 2, 1);
    p.rect('#3c7c94', 0, -21, 4, 3); p.rect('#6cb4c8', 0, -21, 4, 1);                            // suitcase, bag
    p.line(INK, -18, -8, -20, -17); p.rect('#e02c34', -21, -18, 2, 2);                          // aerial
    return { driver: [2, -9.5], head: [22, -1.5], brake: [-22, 0] };
  },

  // An expedition jeep: canvas top, spare wheel, winch, jerrycan.
  tzip(p, t, w) {
    const canvas = ramp('#c8a878');
    p.hull(canvas, [[-21, -8], [-20.5, -14.5], [-19, -16.6], [5, -16.6], [7.5, -15], [8, -7]], [[-21, -5], [8, -5]], [[-21, -9], [8, -9]]);
    for (const x of [-15, -9]) p.line(canvas[2], x, -16, x, -7);
    p.glass([[-19, -14], [-11, -14], [-11, -8], [-19.6, -8]], -26);
    p.poly('#2c2838', [[-7, -14.6], [5, -14.6], [8, -6], [-7, -6]]); p.rect('#7a4a34', -7, -12, 3, 6); p.rect('#9c6444', -7, -12, 1, 6);   // open cab with a seat
    p.hull(t, [[-24, -4], [-23, -6], [8, -6], [10, -7.6], [21, -7], [24, -5.4]], [[-24, 4], [24, 4]], [[-24, -3], [24, -3.6]]);
    p.line(t[2], 6, -16, 10, -7); p.line(t[5], 7, -16, 11, -7);                                  // windscreen frame
    p.line(GLASS[3], 8, -14, 10, -9);
    p.rect(t[2], -8, -5, 1, 8); p.rect(t[2], 8, -5, 1, 8); p.rect(CHROME[2], -6, -4, 3, 1); p.rect(INK, 7, -4, 1, 2); p.rect(INK, 7, 0, 1, 2);
    const star = ['..w..', 'wwwww', '.www.', '.w.w.']; star.forEach((r, j) => [...r].forEach((c, i) => { if (c === 'w') p.set(-2 + i, -2 + j, '#f0ecd8'); }));
    for (let i = 0; i < 4; i++) p.rect(t[1], 12 + i * 2, -5, 1, 2);                                // bonnet vents
    p.arch(...w[0], [RUBBER[1], RUBBER[3]]); p.arch(...w[1], [RUBBER[1], RUBBER[3]]);
    p.rect(RUBBER[1], -8, 4, 16, 2); p.rect(RUBBER[3], -8, 4, 16, 1);                              // running board
    p.rect(t[1], 24, -5, 1, 7); p.lamp(23, -2.5, 1.9, HEAD); p.rect(AMBER[0], 22, 1, 2, 1);
    p.rect(TAIL[0], -24, -3, 2, 3); p.set(-24, -3, TAIL[1]);
    p.rect(CHROME[0], 24, 2, 4, 3); p.rect(CHROME[1], 24, 2, 4, 1); p.rect('#d83a2a', 28, 3, 1, 2);   // winch and hook
    p.rim(t[0], t[1]);
    for (let y = -10; y < 2; y++) { const e = y === -10 || y === 1; p.rect(e ? RUBBER[0] : RUBBER[1], -30 + (e ? 1 : 0), y, e ? 4 : 5, 1); if (!e && y % 2) p.rect(RUBBER[3], -30, y, 1, 1); }   // spare wheel
    p.rect(CHROME[1], -26, -6, 1, 4);
    p.rect(INK, -19, -19, 24, 1); for (const x of [-18, -8, 3]) p.rect(INK, x, -18, 1, 1);           // roof rack
    p.rect('#b83428', -17, -25, 5, 6); p.rect('#e46a50', -17, -25, 5, 1); p.rect('#7c2018', -13, -24, 1, 5); p.rect('#e46a50', -15, -23, 1, 3);   // jerrycan
    p.rect('#7a5c38', -11, -23, 8, 4); p.rect('#a8844c', -11, -23, 8, 1); p.rect('#4c3820', -8, -23, 1, 4);   // crate
    for (const x of [-1, 2]) { p.rect(INK, x, -22, 3, 3); p.rect(HEAD[0], x + 1, -22, 2, 2); }
    p.line(RUBBER[1], 12, -8, 10, -17, 1); p.rect(RUBBER[1], 9, -19, 3, 2);                        // snorkel
    return { driver: [1, -11], head: [24, -2.5], brake: [-24, -2] };
  },

  // The classic small racer: white roof, stripes, chrome grille.
  mini(p, t, w) {
    const white = ramp('#f4f6fa');
    p.hull(t, [[-18.5, 0], [-17.5, -4], [-14.5, -5.8], [-12.6, -10.6], [-10.5, -12.4], [3, -12.6], [5.5, -11], [8.6, -5.8], [14, -5], [17, -3.4], [18.5, 0]],
      [[-18.5, 2], [-16, 4.4], [16, 4.4], [18.5, 2]], [[-18, -2], [-8, -4.4], [9, -4.4], [18, -2]]);
    p.each((x, y) => { if (p.get(x, y) && y < -10) p.set(x, y, white[y === -13 ? 6 : y < -11 ? 5 : 3]); });
    p.glass([[-4, -10], [-10, -10], [-11.6, -5.4], [-4, -5.4]], -15);
    p.glass([[-2.4, -10], [4, -10], [6.8, -5.4], [-2.4, -5.4]], -6);
    p.rect(t[2], -3, -5, 1, 8); p.line(t[2], 7, -5, 7, 3); p.rect(CHROME[3], -1, -3, 3, 1);
    p.poly(white[5], [[10, -5.6], [15, -4.8], [16.4, -3.4], [10, -4]]); p.rect(white[4], -8, 0, 15, 1); p.rect(white[3], -8, 1, 15, 1);
    p.disc(white[5], 2.5, 0, 2.4); p.rect(INK, 2, -1, 1, 3); p.set(1, -1, INK);                      // number 1
    p.arch(...w[0], [t[2], t[6]]); p.arch(...w[1], [t[2], t[6]]);
    p.lamp(16, -1.2, 1.8, HEAD); p.rect(CHROME[2], 18, -1, 1, 3); p.rect(AMBER[0], 16, 1, 2, 1);
    p.rect(TAIL[0], -18, -1, 2, 3); p.set(-18, -1, TAIL[1]);
    for (const x of [16, -20]) { p.rect(CHROME[2], x, 3, 4, 1); p.rect(CHROME[0], x, 4, 4, 1); }
    p.rect(CHROME[2], 7, -8, 2, 2);
    p.rim(t[0], t[1]);
    p.rect(CHROME[0], 15, 4, 1, 1); p.lamp(18.6, 1.6, 1, HEAD);                                    // fog lamp
    for (let i = 0; i < 3; i++) p.rect(i % 2 ? INK : white[6], -9 + i * 4, -14, 4, 1); p.rect(CHROME[1], -14, 3, 3, 1);
    return { driver: [1.6, -7.8, 'small'], head: [18, -1], brake: [-18, 0] };
  },

  // A low endurance racer: canopy, intakes, rear wing.
  agonistiko(p, t, w) {
    const white = ramp('#f4f4f4');
    p.hull(t, [[-28, -2], [-27, -5], [-20, -6.4], [-13, -6.4], [-9, -9], [-5, -10], [0, -9.6], [5, -6.4], [9, -4.6], [15, -5.2], [21, -4.8], [25, -2.4], [29.5, 1.5]],
      [[-28, 2], [-26, 4.4], [27, 4.4], [29.5, 3]], [[-28, -2], [-12, -3.4], [8, -3], [29, 1]]);
    p.glass([[-7, -8.6], [0, -8.4], [4.6, -5.2], [-8.4, -5.2]], -5);
    p.poly(white[5], [[-6, -4], [10, -3.4], [27, 0.6], [27, 1.8], [10, -1.8], [-6, -2.4]]); p.rect(white[5], -4, -10, 3, 1);
    p.poly(INK, [[-15, -4.4], [-9, -4.4], [-7, -1], [-13, -1]]); p.line(CHROME[1], -15, -5, -9, -5);   // side intake
    p.disc(white[6], 1.5, 0.6, 3.4); p.rect(INK, 0, -1, 3, 1); p.rect(INK, 2, 0, 1, 1); p.rect(INK, 1, 1, 1, 2);   // number 7
    for (let i = 0; i < 3; i++) { p.rect(t[1], 14 + i * 2, -5, 1, 2); p.rect(t[1], -23 + i * 2, -6, 1, 2); }           // louvres
    p.arch(...w[0], [t[2], t[6]]); p.arch(...w[1], [t[2], t[6]]);
    p.poly(HEAD[0], [[21, -3.6], [25, -2], [26, -0.6], [22, -1.6]]); p.set(22, -3, HEAD[1]); p.set(24, -2, HEAD[1]);
    p.rect(TAIL[0], -28, -3, 2, 3); p.set(-28, -3, TAIL[1]);
    p.rect('#282630', -11, 4, 22, 1); p.rect('#5c5a68', -11, 3, 22, 1);                             // skirt
    p.rim(t[0], t[1]);
    p.rect(INK, 24, 4, 7, 1); p.rect(CHROME[0], 25, 3, 4, 1);                                       // splitter
    p.rect('#282630', -25, -12, 2, 7); p.rect('#282630', -20, -11, 1, 5);                            // wing
    p.rect(t[4], -31, -15, 14, 2); p.rect(t[6], -31, -15, 14, 1); p.rect(t[1], -31, -13, 14, 1); p.rect(INK, -32, -17, 2, 6); p.rect(white[5], -32, -16, 1, 3);
    p.rect(CHROME[1], -31, 2, 3, 2); p.rect(INK, -31, 3, 1, 1); p.rect('#e8ecf4', -2, -12, 1, 2);
    return { driver: [-1.2, -6.8, 'small'], head: [26, -1], brake: [-28, -2] };
  },

  // A monster pick-up on a bare steel frame: flames, stacks, a light bar.
  teras(p, t, w) {
    for (const s of [-1, 1]) { p.line(CHROME[0], s * 4, 5, s * 20, 2, 2); p.line(CHROME[1], s * 4, 2, s * 19, -1); }   // links to the axles
    p.rect('#3a3644', -19, 1, 38, 3); p.rect('#6c687c', -19, 1, 38, 1); for (let x = -16; x < 18; x += 6) p.rect(INK, x, 2, 2, 1);
    p.rect('#e0a030', -5, 4, 9, 3); p.rect('#fcd878', -5, 4, 9, 1); p.rect(CHROME[0], -8, 5, 3, 1); p.rect(CHROME[0], 4, 5, 3, 1);   // gearbox
    p.hull(t, [[-24, -7], [-23, -10], [-14, -10], [-13, -16], [-11, -18.4], [3, -18.6], [6.5, -16], [10, -10.8], [20, -10.6], [24, -8.6]],
      [[-24, 1], [24, 1]], [[-24, -7], [24, -7.4]]);
    p.glass([[-4, -16.6], [-10, -16.6], [-11, -11], [-4, -11]], -20); p.glass([[-2, -16.6], [3, -16.6], [7.4, -11], [-2, -11]], -10);
    p.rect(t[2], -3, -10, 1, 9); p.line(t[2], 9, -10, 9, -2); p.rect(CHROME[3], -1, -8, 3, 1); p.rect(t[1], -14, -10, 1, 9);
    const flame = (c, k) => p.poly(c, [[22, -7 + k], [12, -7 + k], [4, -8 + k * 1.6], [8, -5.6], [-3 + k * 4, -5], [7, -3.6], [1 + k * 4, -1.6 - k], [12, -2 - k], [22, -1 - k]]);
    flame('#e8541c', 0); flame('#fca82c', 1); flame('#fff0a0', 1.9);
    p.arch(...w[0], [t[2], t[6]]); p.arch(...w[1], [t[2], t[6]]);
    p.rect(CHROME[1], 23, -8, 3, 6); for (let y = -7; y < -2; y += 2) p.rect(INK, 23, y, 3, 1); p.lamp(23, -8.4, 1.6, HEAD);
    p.rect(TAIL[0], -25, -8, 2, 4); p.set(-25, -8, TAIL[1]);
    p.line(CHROME[2], 26, -10, 27, -1, 1); p.rect(CHROME[1], 25, -1, 3, 2); p.rect(CHROME[1], -27, -2, 3, 2);   // bull bar, bumper
    p.rim(t[0], t[1]);
    for (const x of [-19, -16]) { p.rect(CHROME[1], x, -25, 2, 15); p.rect(CHROME[3], x, -25, 1, 15); p.rect(INK, x - 1, -26, 3, 1); p.rect(CHROME[0], x, -18, 2, 1); }   // stacks
    p.rect(INK, -12, -21, 15, 1); p.rect(INK, -11, -20, 1, 1); p.rect(INK, 1, -20, 1, 1);
    for (let x = -11; x < 2; x += 4) { p.rect(INK, x, -25, 4, 4); p.rect(HEAD[0], x + 1, -24, 2, 2); p.set(x + 1, -24, HEAD[1]); }           // light bar
    return { driver: [1.6, -13.4, 'small'], head: [25, -8], brake: [-25, -6] };
  },

  // A lunar rover: gold foil, tubes, a solar panel and a dish.
  selinakatos(p, t, w) {
    p.poly('#24386c', [[-27, -13], [-13, -17], [-12, -15], [-26, -11]]); for (let i = 0; i < 4; i++) p.line('#5c84d0', -25 + i * 4, -13 - i, -24 + i * 4, -11 - i); p.line('#a8c4f4', -27, -14, -13, -18);   // panel
    p.line(CHROME[1], -20, -12, -18, -3);
    p.rect('#5c4a3c', -8, -5, 8, 3); p.rect('#8a7058', -9, -10, 2, 8);                                  // seat
    p.hull(t, [[-7, -7], [-5, -8.6], [-1, -8.6], [2, -5], [3, -3]], [[-7, -2], [3, -2]]);                // space suit
    p.rect(t[2], -11, -11, 3, 9); p.rect(t[5], -11, -11, 1, 9); p.rect('#e0702c', -10, -9, 1, 2); p.line(t[3], 0, -6, 6, -7, 2); p.rect('#e0702c', -3, -6, 2, 1);   // life support, arm
    for (const [a, b] of [[[-13, -2], [-12, -15]], [[-12, -15], [3, -15]], [[3, -15], [8, -3]]]) { p.line(t[2], a[0] + 1, a[1], b[0] + 1, b[1]); p.line(t[6], a[0], a[1], b[0], b[1]); }   // cage
    p.rect('#3a4054', 7, -9, 4, 6); p.rect('#7ae8ff', 7, -8, 1, 2); p.rect(CHROME[1], 6, -10, 5, 1);         // console
    const foil = GOLD;
    p.hull([INK, foil[0], foil[0], foil[1], foil[2], foil[2], foil[3]], [[-24, -1], [-22, -3], [22, -3], [24.5, -1]], [[-24, 2], [-20, 4], [20, 4], [24.5, 2]]);
    p.each((x, y) => { if (y > -3 && y < 3 && x > -23 && x < 23 && hash(Math.floor((x + y) / 2) * 31 + Math.floor((x - y) / 3) * 17) > 0.72) p.set(x, y, foil[hash(x * 7 + y) > 0.5 ? 3 : 1]); });
    p.rect(t[5], -6, -2, 12, 5); p.rect(t[3], -6, 2, 12, 1); p.rect('#2c5cb0', -4, -1, 6, 3); p.rect('#ffffff', -4, 0, 6, 1); p.rect('#ffffff', -3, -1, 1, 3);   // flag
    for (const [x, y, r] of w) p.disc((a, b) => (Math.hypot(a + 0.5 - x, b + 0.5 - y) > r - 0.4 && b < y - 3 ? t[5] : p.get(a, b)), x, y, r + 0.8);   // mudguards
    p.lamp(24, -1, 1.5, HEAD); p.rect(TAIL[0], -25, -1, 2, 2);
    p.rim(t[0], t[1]);
    p.rect(CHROME[1], 17, -14, 1, 11); p.poly(t[5], [[13, -20], [16, -21], [21, -15], [20, -13]]); p.line(t[3], 14, -19, 20, -14); p.line(CHROME[0], 18, -18, 21, -20); p.rect('#ff5a50', 21, -21, 2, 2);   // dish
    p.rect(t[4], -21, -8, 7, 5); p.rect(t[6], -21, -8, 7, 1); p.rect(t[2], -18, -7, 1, 4); p.rect('#e0702c', -20, -6, 1, 2);   // crate
    return { driver: [-3, -12, 'astronaut'], head: [25, -1], brake: [-25, 0] };
  },

  // A claw-foot bathtub with everything one needs.
  baniera(p, t, w) {
    p.rect(CHROME[1], -17, -25, 1, 19); p.rect(CHROME[3], -17, -25, 1, 6); p.line(CHROME[2], -17, -25, -6, -25); p.rect(CHROME[1], -9, -24, 7, 2); p.rect(CHROME[3], -9, -24, 7, 1);   // shower
    for (const [x, y] of [[-8, -21], [-5, -20], [-7, -18], [-3, -21], [-4, -17]]) p.rect('#a4dcf4', x, y, 1, 2);
    const skin = '#f0b890'; p.rect(skin, -4, -10, 7, 4); p.rect('#d89870', -4, -10, 1, 4); p.line(skin, 2, -9, 7, -11, 2);   // shoulders, a waving arm
    const foam = [[-13, -8, 3], [-9, -9, 3.4], [6, -8, 3], [10, -9, 3.2], [14, -7.6, 2.4], [-1, -7.4, 2.6]];
    for (const [x, y, r] of foam) p.disc((a, b) => (b < y - r * 0.2 ? '#ffffff' : (a + b) & 1 ? '#d4ecfa' : '#b4dcf4'), x, y, r);
    p.hull(t, [[-20, -7], [-18, -8], [18, -6.6], [20.5, -5.6]], [[-20, -6], [-17.5, 0], [-13, 4.4], [13, 4.4], [17.5, 0], [20.5, -4.6]], [[-20, -4], [20, -3]]);
    p.each((x, y) => { if (!p.get(x, y) || y < -5) return; if (x > 8 && x < 11 && y < 2) p.set(x, y, t[6]); if (x > -14 && x < -11 && y < 1) p.set(x, y, t[2]); });   // enamel
    for (let x = -15; x < 16; x++) p.set(x, Math.round(-1 + 1.2 * Math.sin(x * 0.8)), '#3c8cd0'); for (let x = -13; x < 14; x += 4) p.set(x, 2, '#7cc0ec');   // painted waves
    p.rect(GOLD[2], -20, -5, 40, 1); for (let x = -18; x < 19; x += 5) p.set(x, -5, GOLD[3]);
    p.poly('#e0484c', [[-9, -8], [-3, -8], [-3, 1], [-9, 0]]); p.rect('#ffffff', -9, -4, 6, 1); p.rect('#ffffff', -9, -2, 6, 1); p.rect('#a82c38', -9, -8, 1, 8);   // towel
    for (const [x, y] of w) { p.line(GOLD[1], x - 3, y - 4, x, y, 2); p.rect(GOLD[2], x - 4, y - 5, 7, 1); }
    p.rect(HEAD[0], 18, -3, 2, 2); p.rect(TAIL[0], -19, -4, 2, 2);
    p.rim(t[0], t[1]);
    p.rect(GOLD[1], 17, -13, 2, 6); p.rect(GOLD[3], 17, -13, 1, 6); p.rect(GOLD[2], 13, -13, 4, 2); p.rect(GOLD[1], 13, -11, 1, 1); p.rect(GOLD[2], 16, -15, 4, 1);   // tap
    p.disc('#fcd030', 8.5, -11, 2.6); p.disc('#fce060', 10.5, -14, 1.9); p.rect('#f0842c', 12, -14, 2, 1); p.set(11, -15, INK); p.rect('#e0a820', 6, -11, 3, 1);   // duck
    return { driver: [-0.5, -13], head: [19, -2], brake: [-19, -3] };
  },
};

// ── wheels ────────────────────────────────────────────────
// What a wheel looks like inside the tyre: (d = distance from the hub 0..1 of the rim, a = angle that
// turns with the wheel, light = −1..1 fixed to the world) → colour, or null to look through it.
const near = (a, n) => { const s = 2 * Math.PI / n, k = mod(a, s); return Math.min(k, s - k); };   // angle to the closest of n spokes
const WHEELS = {
  kitrinaki: { tyre: 0.62, band: '#f0ecdc', rim: (d, a, l) => (d < 0.32 ? '#d83a2a' : d < 0.45 ? CHROME[3] : near(a, 5) < 0.3 ? '#3a4054' : CHROME[l > 0.1 ? 2 : 1]) },
  tzip: { tyre: 0.6, lugs: 14, rim: (d, a, l) => (d < 0.28 ? '#3c4c1c' : d < 0.38 ? INK : near(a, 6) < 0.22 && d > 0.5 && d < 0.8 ? INK : l > 0 ? '#d8c890' : '#a89460') },
  mini: { tyre: 0.68, rim: (d, a, l) => (d < 0.25 ? '#f0d020' : near(a, 8) * d < 0.13 || d > 0.86 ? (l > 0 ? '#ffffff' : '#c4ccdc') : '#3a4054') },
  agonistiko: { tyre: 0.76, rim: (d, a, l) => (d < 0.2 ? '#e0453a' : near(a, 5) * d < 0.13 || d > 0.88 ? (l > 0 ? GOLD[3] : GOLD[2]) : near(a - 0.9, 1) < 0.5 && d > 0.45 ? '#c02828' : d > 0.35 ? '#6c7488' : '#3a4054') },
  teras: { tyre: 0.52, lugs: 16, deep: true, rim: (d, a, l) => (d < 0.26 ? '#8a4fc4' : d < 0.34 ? CHROME[0] : near(a, 6) * d < 0.12 ? CHROME[1] : d > 0.86 ? CHROME[3] : near(a, 6) < 0.32 && d > 0.45 && d < 0.75 ? '#3a4054' : CHROME[l > 0 ? 2 : 1]) },
  selinakatos: { tyre: 0.72, mesh: true, rim: (d, a, l) => (d < 0.3 ? GOLD[l > 0 ? 3 : 1] : near(a, 6) * d < 0.13 ? (near(a, 1) < 0.5 ? '#f08038' : CHROME[l > 0 ? 3 : 2]) : '#3a4054') },
  baniera: { tyre: 0.76, rim: (d, a, l) => (d < 0.24 ? GOLD[3] : near(a, 10) * d < 0.09 || d > 0.86 ? GOLD[l > 0 ? 2 : 1] : '#5a4430') },
};

export function paintWheel(id, R, phase) {
  const look = WHEELS[id], out = look.deep ? R + 0.6 : R, size = 2 * Math.ceil(out), c = size / 2, p = new Painter(size, size, 0, 0);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + phase, light = (dx * 0.4 - dy) / (d || 1);
    if (d > out) continue;
    const lug = look.lugs && mod(Math.floor(a / Math.PI * look.lugs), 2);
    if (d > R * look.tyre) {
      const k = (d - R * look.tyre) / (R * (1 - look.tyre));        // 0 at the rim, 1 at the tread
      if (look.deep && d > R - 0.7 && !lug) continue;                // gaps between the big lugs
      let col = d > R - 1 ? (look.lugs && lug ? RUBBER[2] : RUBBER[0]) : k > 0.55 ? RUBBER[look.lugs && lug ? 2 : 1] : RUBBER[1];
      if (k > 0.2 && k < 0.6 && light > 0.55) col = RUBBER[3];       // sheen on the upper flank
      if (look.band && k > 0.1 && k < 0.4) col = light > -0.2 ? look.band : '#c4bcb0';
      if (look.mesh) col = d > R - 1.1 ? CHROME[light > 0 ? 2 : 1] : near(a, 12) < 0.09 ? CHROME[1] : '#4c5468';
      p.set(x, y, col);
    } else {
      const col = look.rim(d / (R * look.tyre), a, light);
      if (col) p.set(x, y, d > R * look.tyre - 0.8 && !look.mesh ? CHROME[light > 0.2 ? 3 : light > -0.4 ? 1 : 0] : col);
    }
  }
  return p.canvas();
}

// ── drivers ───────────────────────────────────────────────
// h hat, H its light, d its shade, s skin, S shaded skin, p cheek, k dark, w white, m mouth, v visor, V its glint
const EYES = { calm: ['ssksk', 'sssss', 'psmmS'], happy: ['ssksk', 'spsss', 'skwwk'], scared: ['swkwk', 'sssss', 'sSkkk'] };
const HEADS = {
  big: f => ['..hHHh..', '.hHHhhh.', 'hhhhhhhd', 'dddddddd', `hSs${EYES[f][0]}`, `hSs${EYES[f][1]}`, `.Ss${EYES[f][2]}`, '..SSss..'],
  small: f => ['.hHHh.', 'hhhhhd', { calm: 'hSsksk', happy: 'hSsksk', scared: 'hSwkwk' }[f], { calm: 'hSssss', happy: 'hSpsss', scared: 'hSsskk' }[f], { calm: '.Ssmm.', happy: '.Skwk.', scared: '.Sskk.' }[f]],
  astronaut: f => ['..wwwww..', '.wwwwwww.', 'wwwvvvvv.', 'wwvvvVVvk', 'wwvvvvVvk', { calm: 'wwvvvvvvk', happy: 'wwvkvvkvk', scared: 'wwvkkkkvk' }[f], 'wwwvvvvv.', '.gwwwwww.', '..ggggg..'],
};
const HATS = { kitrinaki: '#d83a2a', tzip: '#e8a020', mini: '#f0d020', agonistiko: '#f4f4f4', teras: '#e8443c', selinakatos: '#f4f4f4', baniera: '#7ad0f0' };

export function paintDriver(id, kind, face) {
  const rows = HEADS[kind](face), p = new Painter(rows[0].length, rows.length, 0, 0), t = ramp(HATS[id]);
  const colors = { h: t[4], H: t[6], d: t[2], s: '#f4c09a', S: '#cc8c68', p: '#f0988c', k: INK, w: '#f8f8fc', m: '#b0584c', g: '#a8b0c4', v: '#e0a030', V: '#fff0b0' };
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (colors[c]) p.set(x, y, colors[c]); }));
  if (id === 'baniera') for (const [x, y] of [[2, 1], [5, 1], [3, 2], [6, 2]]) p.set(x, y, '#ffffff');   // dotted bathing cap
  return p.canvas();
}

export function paintBody(spec) {
  const p = new Painter(FRAME.w, FRAME.h, FRAME.x, FRAME.y), PX = 16;
  const wheels = spec.wheels.map(w => [w.x * PX, -w.y * PX - 0.6, w.radius * PX + 1.6]);
  const { driver: [x, y, kind = 'big'], head, brake } = BODIES[spec.id](p, ramp(spec.color), wheels);
  return { canvas: p.canvas(), driver: { x, y, kind }, head: { x: head[0], y: head[1] }, brake: { x: brake[0], y: brake[1] } };
}
