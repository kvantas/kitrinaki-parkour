// Sky, clouds and scrolling scenery layers, pre-rendered as seamless tiles.
//
// A palette names its scene (`scene: 'country'`); worlds without one use the simple hills below.
// A scene is { layers, clouds, sky(ctx, t, camPx), fore, buried }:
//   layers: back to front, { period (px), top (screen y of the layer's y = 0), factor (scroll speed),
//     head (px of canvas above y = 0 for tall things), paint(k), live(ctx, k, x0, y0, t) }
//     `paint` draws the tile once; `live` draws moving parts every frame, for each visible tile.
//     k = { g, P: period, h: height below y = 0, pal, sunDir, pixels(fn), wrap(draw) } and is kept,
//     so `paint` can leave positions in it for `live`.
//   clouds: { kind: 'puffy' | 'bank', count }
//   fore: dark silhouettes { w, h, paint(g) } passing in front of the earth
//   buried: surface name → things in the ground { w, h, near (just under the surface), paint(g, ground) }

import { makeCanvas, shade } from './sprites.js';
import { hash } from './hash.js';
import { W, H, TAU, bayer, blob, clamp01, disc, hexRgb, mixRgb, mod, noise, pixelCanvas } from './pixels.js';
import { country } from './scenes/country.js';
import { city } from './scenes/city.js';

const SLACK = 12; // px a layer may move up or down with the camera height

// ── the simple scene: three layers of recoloured hills ────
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
  rock(g, x, y, d) {
    for (let i = 0; i < 4; i++) disc(g, x - 5 + i * 3, y - 3 - (i % 2) * 2, 4, i % 2 ? d.b : d.a);
  },
};

// Light falls from the sun's side: faces turned to it get a lit strip, the others a shaded one.
const paintHills = key => ({ g, P, pal, sunDir, pixels }) => {
  const colors = pal[key], seed = key.charCodeAt(0) * 1000;
  const ys = Array.from({ length: P }, (_, x) => Math.round(surface[key](x, P)));
  const fill = hexRgb(colors.fill), ridge = hexRgb(colors.top);
  const lit = mixRgb(fill, ridge, 0.5), dark = mixRgb(fill, [0, 0, 0], 0.14);
  const haze = hexRgb(pal.sky[1]), cap = pal.caps && hexRgb(pal.caps);
  const far = key === 'far', strip = far ? 18 : key === 'mid' ? 7 : 3;
  const cols = ys.map((_, x) => {
    const slope = (ys[(x + 3) % P] - ys[(x + P - 3) % P]) * sunDir;   // over 6 px, so small bumps don't stripe
    const face = slope > 1 ? lit : slope < -1 ? dark : fill;
    const depth = strip + Math.round(strip * 0.25 * Math.sin(x * 0.21));
    return { face, depth, capEnd: cap ? 34 + Math.round(2 * Math.sin(x * 0.7) + hash(x + seed) * 2) : -1 };
  });
  pixels((x, y) => {
    const dy = y - ys[x], { face, depth, capEnd } = cols[x];
    if (dy < 0) return null;
    let c = dy === 0 ? ridge : dy < depth - 2 || (dy < depth && bayer(x, y) < 0.5) ? face : fill;
    if (far && y < capEnd && dy < 14) c = face === dark ? mixRgb(cap, fill, 0.35) : cap;
    if (!far && dy > 10 && (dy === 14 || dy === 28) && (x + y) & 1) c = dark;         // field contours
    if (far && y > 64 && bayer(x, y) < clamp01((y - 64) / 40) * 0.5) c = mixRgb(c, haze, 0.4);   // haze
    if (key === 'near' && dy > 6 && hash(x * 977 + y + seed) < 0.05) c = dark;  // speckle
    return c;
  });
  if (key === 'mid') {
    for (let i = 0; i < 26; i++) {
      const x = 8 + Math.floor(hash(seed + i) * (P - 16));
      DECOR[pal.decor.kind](g, x, ys[x] + 2, pal.decor);
    }
  } else if (key === 'near') {
    for (let i = 0; i < 14; i++) {
      const x = 6 + Math.floor(hash(seed + i) * (P - 12)), y = ys[x] + 4;
      disc(g, x, y - 3, 5, colors.top); disc(g, x + 1, y - 2, 4, colors.fill);
    }
  }
};

const basic = {
  layers: [
    { period: 512, top: 20, factor: 0.1, paint: paintHills('far') },
    { period: 512, top: 70, factor: 0.25, head: 40, paint: paintHills('mid') },
    { period: 384, top: 105, factor: 0.5, paint: paintHills('near') },
  ],
  clouds: { kind: 'puffy', count: 6 },
};
const SCENES = { country, city };

function buildLayer(spec, pal) {
  const { period: P, top, head = 0 } = spec, h = H - top + SLACK + 8;
  const img = makeCanvas(P, h + head), g = img.getContext('2d');
  g.translate(0, head);
  const k = {
    g, P, h, pal, sunDir: (pal.sun?.x ?? 0) < W / 2 ? -1 : 1,
    pixels: fn => g.drawImage(pixelCanvas(P, h + head, (x, y) => fn(x, y - head)), 0, -head),
    wrap(draw) { for (const ox of [-P, 0, P]) { g.save(); g.translate(ox, 0); draw(); g.restore(); } },   // across the tile's edges
  };
  spec.paint(k);
  return { ...spec, head, img, k };
}

// Sky: a few colour steps blended with ordered dither, the sun (or the Earth) with a dithered glow.
const SKY_STEPS = 7;
function buildSky(pal) {
  const c0 = hexRgb(pal.sky[0]), c1 = hexRgb(pal.sky[1]);
  const steps = Array.from({ length: SKY_STEPS }, (_, i) => mixRgb(c0, c1, i / (SKY_STEPS - 1)));
  const sun = pal.sun, glow = sun && hexRgb(sun.glow), G = sun ? sun.r * 1.3 + 6 : 0;
  const cv = pixelCanvas(W, H, (x, y) => {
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
    return c;
  }), g = cv.getContext('2d');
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

// Clouds: lumpy bodies lit from the sun's side with a ragged flat base, or long low banks.
const CLOUD_PERIOD = 900;
function buildClouds(pal, { kind, count }) {
  if (!pal.cloud) return [];
  const [light, dim] = pal.cloud, bright = hexRgb(light)[1] > 190;
  const tones = [dim, dim, light, shade(light, bright ? 0.6 : 0.14)], sunDir = (pal.sun?.x ?? 0) < W / 2 ? -1 : 1;
  return Array.from({ length: count }, (_, v) => {
    const r = i => hash(v * 97 + i * 13 + 5), big = v % 3 !== 0, bank = kind === 'bank';
    const w = bank ? 90 + Math.floor(r(1) * 90) : big ? 56 + Math.floor(r(1) * 40) : 24 + Math.floor(r(1) * 16);
    const h = bank ? 16 : big ? 30 : 14, cv = makeCanvas(w, h), g = cv.getContext('2d'), n = Math.round(w / (bank ? 5 : big ? 9 : 6));
    const base = h - 3, discs = Array.from({ length: n }, (_, i) => {
      const f = (i + 0.5) / n, hump = Math.sin(Math.PI * f), size = (bank ? 2.5 + 4.5 * hump : (big ? 3.5 : 2) + (big ? 8 : 4) * hump) * (0.75 + 0.45 * r(i + 20));
      return [Math.round(size + f * (w - 2 * size)), base - size * (0.35 + 0.5 * hump * r(i + 40)), size];
    });
    blob(g, discs, tones, sunDir);
    for (let x = 0; x < w; x++) g.clearRect(x, base - (hash(Math.floor(x / 4) + v * 50) > 0.6 ? 1 : 0), 1, h);
    return { img: cv, x: (v + 0.7 * r(2)) * CLOUD_PERIOD / count, y: bank ? 8 + Math.floor(r(3) * 44) : big ? 8 + Math.floor(r(3) * 34) : 40 + Math.floor(r(3) * 18), speed: big ? 1 : 0.6 };
  });
}

const scenes = new Map();

export function sceneFor(pal) {
  if (!scenes.has(pal)) {
    const def = SCENES[pal.scene] ?? basic;
    scenes.set(pal, { pal, def, sky: buildSky(pal), clouds: buildClouds(pal, def.clouds), layers: def.layers.map(spec => buildLayer(spec, pal)) });
  }
  return scenes.get(pal);
}

// camX/camY in metres, t in seconds (moving parts), refY = camera height at the start.
export function drawParallax(ctx, scene, camX, camY, refY, t) {
  const camPx = camX * 16;
  ctx.drawImage(scene.sky, 0, 0);
  if (scene.pal.stars) drawStars(ctx, t);
  for (const c of scene.clouds) ctx.drawImage(c.img, Math.round(mod(c.x - (camPx * 0.05 + t * 3) * c.speed, CLOUD_PERIOD) - 180), c.y);
  scene.def.sky?.(ctx, t, camPx);
  for (const layer of scene.layers) {
    const scroll = Math.floor(mod(camPx * layer.factor, layer.period));
    const off = Math.max(0, Math.min(2 * SLACK, Math.round(SLACK + (camY - refY) * 16 * layer.factor * 0.5)));
    const y = layer.top - SLACK + off;
    for (let x = -scroll; x < W; x += layer.period) ctx.drawImage(layer.img, x, y - layer.head);
    if (layer.live) for (let x = -scroll - layer.period; x < W + layer.period; x += layer.period) layer.live(ctx, layer.k, x, y, t);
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
