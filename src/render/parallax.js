// Sky, clouds and three scrolling scenery layers, pre-rendered as seamless tiles.

import { makeCanvas, shade } from './sprites.js';
import { hash } from './hash.js';

const W = 384, H = 216;
const TAU = Math.PI * 2;
const SLACK = 12; // px a layer may move up or down with the camera height
const LAYERS = [
  { key: 'far', period: 512, top: 20, factor: 0.1 },
  { key: 'mid', period: 512, top: 70, factor: 0.25 },
  { key: 'near', period: 384, top: 105, factor: 0.5 },
];
const CLOUD_PERIOD = 768;

const lerp = (a, b, t) => a + (b - a) * t;
const mod = (a, n) => ((a % n) + n) % n;
const clamp01 = v => Math.max(0, Math.min(1, v));

// 4×4 ordered-dither thresholds in (0, 1): a pixel takes the next colour when its mix > threshold.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

const hexRgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mixRgb = (a, b, t) => a.map((v, k) => Math.round(lerp(v, b[k], t)));

// Smooth 2-D value noise in [0, 1) on a grid of `cell` px.
function noise(x, y, cell, seed) {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell), fx = x / cell - gx, fy = y / cell - gy;
  const h = (i, j) => hash((gx + i) * 7919 + (gy + j) * 104729 + seed);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h(0, 0), h(1, 0), sx), lerp(h(0, 1), h(1, 1), sx), sy);
}

// RGBA pixel buffer written straight into ImageData (much faster than one fillRect per pixel).
function pixels(w, h) {
  const img = new ImageData(w, h), d = img.data;
  return {
    img,
    set(x, y, c) { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; },
  };
}

function disc(g, cx, cy, r, color) {
  g.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const hw = Math.floor(Math.sqrt(r * r - dy * dy + 0.5));
    g.fillRect(cx - hw, cy + dy, 2 * hw + 1, 1);
  }
}

// Surface height (px from the layer's top) of each layer at column x.
const surface = {
  far(x, P) { // pointy ridges
    const r = (k, ph) => 1 - Math.abs(Math.sin(TAU * k * x / P + ph));
    return 22 + (1 - (0.55 * r(3, 0.4) + 0.3 * r(7, 1.9) + 0.15 * r(13, 4.1))) * 62;
  },
  mid(x, P) { // rolling hills
    return 38 + 14 * Math.sin(TAU * 2 * x / P + 1) + 7 * Math.sin(TAU * 5 * x / P + 3) + 3 * Math.sin(TAU * 11 * x / P);
  },
  near(x, P) {
    return 22 + 5 * Math.sin(TAU * 3 * x / P + 2) + 3 * Math.sin(TAU * 8 * x / P);
  },
};

const DECOR = {
  tree(g, x, y, d) {
    g.fillStyle = d.trunk; g.fillRect(x - 1, y - 6, 2, 6);
    g.fillStyle = shade(d.trunk, -0.3); g.fillRect(x, y - 6, 1, 6);
    disc(g, x, y - 11, 6, d.a); disc(g, x + 2, y - 9, 4, shade(d.a, -0.25)); disc(g, x - 2, y - 13, 3, d.b);
    g.fillStyle = shade(d.b, 0.35); g.fillRect(x - 3, y - 15, 2, 1);
  },
  pine(g, x, y, d) {
    g.fillStyle = d.trunk; g.fillRect(x - 1, y - 3, 2, 3);
    for (let i = 0; i < 3; i++) for (let row = 0; row < 7; row++) {
      const hw = Math.floor(row / 2) + 1 + i;
      g.fillStyle = row < 2 ? d.b : d.a;
      g.fillRect(x - hw, y - 4 - i * 5 - (6 - row), 2 * hw + 1, 1);
    }
  },
  cactus(g, x, y, d) {
    g.fillStyle = d.a;
    g.fillRect(x - 1, y - 16, 3, 16); g.fillRect(x - 5, y - 11, 4, 2); g.fillRect(x - 5, y - 15, 2, 5);
    g.fillRect(x + 2, y - 9, 4, 2); g.fillRect(x + 4, y - 13, 2, 5);
    g.fillStyle = d.b; g.fillRect(x, y - 16, 1, 16);
    g.fillStyle = shade(d.a, -0.3); g.fillRect(x + 1, y - 15, 1, 15); g.fillRect(x + 5, y - 12, 1, 4);
  },
  building(g, x, y, d) {
    const w = 12 + Math.floor(hash(x) * 8), h = 26 + Math.floor(hash(x + 9) * 26);
    g.fillStyle = d.a; g.fillRect(x - w / 2, y - h, w, h);
    g.fillStyle = shade(d.a, -0.25); g.fillRect(x + w / 2 - 3, y - h, 3, h);   // side in shadow
    g.fillStyle = shade(d.a, 0.2); g.fillRect(x - w / 2, y - h, w, 1);         // roof edge
    g.fillStyle = d.b;
    for (let wy = y - h + 4; wy < y - 4; wy += 6) for (let wx = x - w / 2 + 2; wx < x + w / 2 - 3; wx += 4) {
      if (hash(wx * 31 + wy) > 0.4) g.fillRect(wx, wy, 2, 3);
    }
  },
  rock(g, x, y, d) {
    for (let i = 0; i < 4; i++) disc(g, x - 5 + i * 3, y - 3 - (i % 2) * 2, 4, i % 2 ? d.b : d.a);
  },
};

// Light falls from the sun's side: faces turned to it get a lit strip, the others a shaded one.
function buildLayer(spec, pal) {
  const { period: P, top } = spec;
  const colors = pal[spec.key], Lh = H - top + SLACK + 8;
  const cv = makeCanvas(P, Lh), g = cv.getContext('2d');
  const seed = spec.key.charCodeAt(0) * 1000;
  const ys = Array.from({ length: P }, (_, x) => Math.round(surface[spec.key](x, P)));
  const fill = hexRgb(colors.fill), ridge = hexRgb(colors.top);
  const lit = mixRgb(fill, ridge, 0.5), dark = mixRgb(fill, [0, 0, 0], 0.14);
  const haze = hexRgb(pal.sky[1]), cap = pal.caps && hexRgb(pal.caps);
  const sunDir = (pal.sun?.x ?? 0) < W / 2 ? -1 : 1;
  const far = spec.key === 'far', strip = far ? 18 : spec.key === 'mid' ? 7 : 3;
  const buf = pixels(P, Lh);
  for (let x = 0; x < P; x++) {
    const slope = (ys[(x + 3) % P] - ys[(x + P - 3) % P]) * sunDir;   // over 6 px, so small bumps don't stripe
    const face = slope > 1 ? lit : slope < -1 ? dark : fill;
    const depth = strip + Math.round(strip * 0.25 * Math.sin(x * 0.21));
    const capEnd = cap ? 34 + Math.round(2 * Math.sin(x * 0.7) + hash(x + seed) * 2) : -1;
    for (let y = ys[x]; y < Lh; y++) {
      const dy = y - ys[x];
      let c = dy === 0 ? ridge : dy < depth - 2 || (dy < depth && bayer(x, y) < 0.5) ? face : fill;
      if (far && y < capEnd && dy < 14) c = face === dark ? mixRgb(cap, fill, 0.35) : cap;
      if (!far && dy > 10 && (dy === 14 || dy === 28) && (x + y) & 1) c = dark;         // field contours
      if (far && y > 64 && bayer(x, y) < clamp01((y - 64) / 40) * 0.5) c = mixRgb(c, haze, 0.4);   // haze
      if (spec.key === 'near' && dy > 6 && hash(x * 977 + y + seed) < 0.05) c = dark;  // speckle
      buf.set(x, y, c);
    }
  }
  g.putImageData(buf.img, 0, 0);
  if (spec.key === 'mid') {
    for (let i = 0; i < 26; i++) {
      const x = 8 + Math.floor(hash(seed + i) * (P - 16));
      DECOR[pal.decor.kind](g, x, ys[x] + 2, pal.decor);
    }
  } else if (spec.key === 'near') {
    for (let i = 0; i < 14; i++) {
      const x = 6 + Math.floor(hash(seed + i) * (P - 12)), y = ys[x] + 4;
      disc(g, x, y - 3, 5, colors.top); disc(g, x + 1, y - 2, 4, colors.fill);
    }
    if (pal.nearKind === 'fence') {
      g.fillStyle = shade(pal.fence, -0.25);
      for (let x = 0; x < P; x += 16) g.fillRect(x, 0 + ys[x] + 2, 3, 11);
      g.fillStyle = pal.fence;
      for (let x = 0; x < P; x++) { g.fillRect(x, ys[x] + 4, 1, 2); g.fillRect(x, ys[x] + 8, 1, 2); }
    }
  }
  return cv;
}

// Sky: a few colour steps blended with ordered dither, the sun (or the Earth) with a dithered glow.
const SKY_STEPS = 7;
function buildSky(pal) {
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  const c0 = hexRgb(pal.sky[0]), c1 = hexRgb(pal.sky[1]);
  const steps = Array.from({ length: SKY_STEPS }, (_, i) => mixRgb(c0, c1, i / (SKY_STEPS - 1)));
  const sun = pal.sun, glow = sun && hexRgb(sun.glow), G = sun ? sun.r * 1.3 + 6 : 0;
  const buf = pixels(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = y / (H - 1) * (SKY_STEPS - 1), band = Math.floor(t);
    let c = steps[Math.min(SKY_STEPS - 1, band + (t - band > bayer(x, y) ? 1 : 0))];
    if (sun) {
      const dx = x + 0.5 - sun.x, dy = y + 0.5 - sun.y, d = Math.hypot(dx, dy);
      if (d <= sun.r) c = sun.kind === 'planet' ? planetPixel(x, y, dx / sun.r, dy / sun.r) : hexRgb(sun.color);
      else if (d < sun.r + G) {
        const level = (1 - (d - sun.r) / G) * 2, base = Math.floor(level);
        const k = [0, 0.25, 0.5][Math.min(2, base + (level - base > bayer(x, y) ? 1 : 0))];
        c = mixRgb(c, glow, k);
      }
    }
    buf.set(x, y, c);
  }
  g.putImageData(buf.img, 0, 0);
  if (pal.stars) {
    for (let i = 0; i < 90; i++) {
      g.fillStyle = hash(i + 5) > 0.7 ? '#ffffff' : '#a9a0d8';
      g.fillRect(Math.floor(hash(i) * W), Math.floor(hash(i + 400) * H * 0.7), 1, 1);
    }
  }
  return cv;
}

// The Earth seen from the Moon: oceans, continents and clouds, lit from the left.
const EARTH = { sea: [60, 120, 216], land: [90, 168, 74], cloud: [240, 244, 255], night: [22, 30, 70], rim: [168, 208, 255] };
function planetPixel(x, y, nx, ny) {
  const r2 = nx * nx + ny * ny;
  let c = noise(x, y, 5, 11) > 0.56 ? EARTH.land : EARTH.sea;
  if (noise(x, y, 3, 29) > 0.72) c = EARTH.cloud;
  if (nx < 0 && r2 > 0.78) c = EARTH.rim;
  const light = -nx * 0.8 - ny * 0.4 + 0.15;
  if (light < -0.35 || (light < -0.1 && bayer(x, y) > 0.5)) c = mixRgb(c, EARTH.night, 0.75);
  return c;
}

// Puffy clouds: a shaded base with lighter puffs raised over it, flat underneath.
function buildClouds(pal) {
  if (!pal.cloud) return [];
  const [light, dim] = pal.cloud;
  return Array.from({ length: 3 }, (_, v) => {
    const w = 44 + v * 10, cv = makeCanvas(w, 22), g = cv.getContext('2d');
    const puffs = Array.from({ length: 5 }, (_, i) => ({
      cx: 8 + Math.floor(i * (w - 16) / 4), r: 5 + Math.floor(hash(v * 7 + i) * 4), cy: 15 - Math.floor(hash(v * 3 + i + 1) * 4),
    }));
    for (const p of puffs) disc(g, p.cx, p.cy, p.r, dim);
    for (const p of puffs) disc(g, p.cx - 1, p.cy - 2, p.r - 1, light);
    g.fillStyle = shade(light, 0.6);
    for (const p of puffs) g.fillRect(p.cx - p.r + 2, p.cy - p.r - 1, Math.max(1, p.r - 2), 1);   // sunlit tops
    g.fillStyle = dim; g.fillRect(2, 16, w - 4, 3);
    g.clearRect(0, 19, w, 3);
    return cv;
  });
}

const scenes = new Map();

export function sceneFor(pal) {
  if (!scenes.has(pal)) {
    scenes.set(pal, {
      pal,
      sky: buildSky(pal),
      clouds: buildClouds(pal),
      layers: LAYERS.map(spec => ({ ...spec, img: buildLayer(spec, pal) })),
    });
  }
  return scenes.get(pal);
}

// camX/camY in metres, t in seconds (cloud drift), refY = camera height at the start.
export function drawParallax(ctx, scene, camX, camY, refY, t) {
  ctx.drawImage(scene.sky, 0, 0);
  if (scene.pal.stars) drawStars(ctx, t);
  scene.clouds.forEach((img, i) => {
    for (let k = 0; k < 2; k++) {
      const x0 = mod(i * 260 + k * 130 - camX * 16 * 0.05 - t * 3, CLOUD_PERIOD);
      ctx.drawImage(img, Math.round(x0 - 60), 16 + i * 17 + k * 11);
    }
  });
  for (const layer of scene.layers) {
    const scroll = Math.floor(mod(camX * 16 * layer.factor, layer.period));
    const off = Math.max(0, Math.min(2 * SLACK, Math.round(SLACK + (camY - refY) * 16 * layer.factor * 0.5)));
    const y = layer.top - SLACK + off;
    for (let x = -scroll; x < W; x += layer.period) ctx.drawImage(layer.img, x, y);
  }
}

// Twinkling stars and, every few seconds, a shooting star.
const SHOOT_EVERY = 6;
function drawStars(ctx, t) {
  for (let i = 0; i < 18; i++) {
    const x = Math.floor(hash(i + 900) * W), y = Math.floor(hash(i + 950) * H * 0.55), b = Math.sin(t * (1 + hash(i + 990)) + i * 2.1);
    if (b < 0.2) continue;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1);
    if (b > 0.85) { ctx.fillStyle = '#c8c0ff'; ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1); }
  }
  const n = Math.floor(t / SHOOT_EVERY), p = (t - n * SHOOT_EVERY) / 0.7;
  if (p >= 1) return;
  const x0 = 40 + hash(n + 77) * (W - 160), y0 = 10 + hash(n + 78) * 40;
  for (let k = 0; k < 8; k++) {
    const q = p - k * 0.025;
    if (q < 0) break;
    ctx.globalAlpha = 1 - k / 8;
    ctx.fillStyle = k ? '#c8c0ff' : '#ffffff';
    ctx.fillRect(Math.round(x0 + q * 110), Math.round(y0 + q * 40), 1, 1);
  }
  ctx.globalAlpha = 1;
}
