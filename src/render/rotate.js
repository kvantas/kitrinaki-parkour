// Clean rotation for pixel art (the RotSprite idea): the sprite is enlarged 8× with Scale2x, which
// rounds its corners without new colours, and every turned frame picks its pixels from that.
// Lines stay whole at any angle instead of breaking up as in a plain rotated drawImage.

import { makeCanvas } from './sprites.js';

const STEPS = 180;      // frames in a full turn (2° apart)
const ZOOM = 8;

function scale2x({ px, w, h }) {
  const out = new Uint32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, e = px[i], b = y ? px[i - w] : e, hh = y < h - 1 ? px[i + w] : e, d = x ? px[i - 1] : e, f = x < w - 1 ? px[i + 1] : e;
    const o = 4 * w * y + 2 * x, mixed = b !== hh && d !== f;
    out[o] = mixed && d === b ? d : e; out[o + 1] = mixed && b === f ? f : e;
    out[o + 2 * w] = mixed && d === hh ? d : e; out[o + 2 * w + 1] = mixed && hh === f ? f : e;
  }
  return { px: out, w: 2 * w, h: 2 * h };
}

export class Turning {
  // origin: the point of the canvas it turns about
  constructor(canvas, origin) {
    this.canvas = canvas; this.origin = origin; this.frames = new Array(STEPS);
    const { width: w, height: h } = canvas;
    this.r = Math.ceil(Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - origin.x, y - origin.y))));
  }

  // Makes the enlarged sprite. Done on the first turned frame, or earlier to avoid a hitch then.
  prepare() {
    if (this.big) return;
    const { width: w, height: h } = this.canvas, img = this.canvas.getContext('2d').getImageData(0, 0, w, h);
    this.big = scale2x(scale2x(scale2x({ px: new Uint32Array(img.data.buffer), w, h })));
  }

  frame(k) {
    if (this.frames[k]) return this.frames[k];
    this.prepare();
    const { px, w, h } = this.big, size = 2 * this.r, cv = makeCanvas(size, size), img = new ImageData(size, size), out = new Uint32Array(img.data.buffer);
    const a = k / STEPS * 2 * Math.PI, cos = Math.cos(a), sin = Math.sin(a);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - this.r, dy = y + 0.5 - this.r;            // on the screen, y down; the sprite turns counter-clockwise by a
      const sx = Math.floor((dx * cos - dy * sin + this.origin.x) * ZOOM), sy = Math.floor((dx * sin + dy * cos + this.origin.y) * ZOOM);
      if (sx >= 0 && sy >= 0 && sx < w && sy < h) out[y * size + x] = px[sy * w + sx];
    }
    cv.getContext('2d').putImageData(img, 0, 0);
    return (this.frames[k] = cv);
  }

  // Draws it with its origin at (x, y), turned by `angle` (radians, counter-clockwise).
  draw(ctx, x, y, angle = 0) {
    const k = ((Math.round(angle / (2 * Math.PI) * STEPS) % STEPS) + STEPS) % STEPS;
    if (k) ctx.drawImage(this.frame(k), Math.round(x) - this.r, Math.round(y) - this.r);
    else ctx.drawImage(this.canvas, Math.round(x - this.origin.x), Math.round(y - this.origin.y));
  }
}
