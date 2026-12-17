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
    disc(g, x, y - 11, 6, d.a); disc(g, x - 2, y - 13, 3, d.b);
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
  },
  building(g, x, y, d) {
    const w = 12 + Math.floor(hash(x) * 8), h = 26 + Math.floor(hash(x + 9) * 26);
    g.fillStyle = d.a; g.fillRect(x - w / 2, y - h, w, h);
    g.fillStyle = d.b;
    for (let wy = y - h + 4; wy < y - 4; wy += 6) for (let wx = x - w / 2 + 2; wx < x + w / 2 - 3; wx += 4) {
      if (hash(wx * 31 + wy) > 0.4) g.fillRect(wx, wy, 2, 3);
    }
  },
  rock(g, x, y, d) {
    for (let i = 0; i < 4; i++) disc(g, x - 5 + i * 3, y - 3 - (i % 2) * 2, 4, i % 2 ? d.b : d.a);
  },
};

function buildLayer(spec, pal) {
  const { period: P, top } = spec;
  const colors = pal[spec.key], Lh = H - top + SLACK + 8;
  const cv = makeCanvas(P, Lh), g = cv.getContext('2d');
  const seed = spec.key.charCodeAt(0) * 1000;
  const ys = Array.from({ length: P }, (_, x) => Math.round(surface[spec.key](x, P)));
  for (let x = 0; x < P; x++) {
    g.fillStyle = colors.fill; g.fillRect(x, ys[x], 1, Lh - ys[x]);
    g.fillStyle = colors.top; g.fillRect(x, ys[x], 1, 1);
  }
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

function buildSky(pal) {
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  const BANDS = 24, c0 = hexRgb(pal.sky[0]), c1 = hexRgb(pal.sky[1]);
  for (let i = 0; i < BANDS; i++) {
    const t = i / (BANDS - 1);
    g.fillStyle = `rgb(${c0.map((v, k) => Math.round(lerp(v, c1[k], t))).join(',')})`;
    g.fillRect(0, Math.floor(i * H / BANDS), W, Math.ceil(H / BANDS));
  }
  if (pal.stars) {
    for (let i = 0; i < 90; i++) {
      g.fillStyle = hash(i + 5) > 0.7 ? '#ffffff' : '#a9a0d8';
      g.fillRect(Math.floor(hash(i) * W), Math.floor(hash(i + 400) * H * 0.7), 1, 1);
    }
  }
  return cv;
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function buildClouds(pal) {
  if (!pal.cloud) return [];
  return Array.from({ length: 3 }, (_, v) => {
    const w = 44 + v * 10, cv = makeCanvas(w, 20), g = cv.getContext('2d');
    for (let i = 0; i < 5; i++) {
      const cx = 8 + Math.floor(i * (w - 16) / 4), r = 5 + Math.floor(hash(v * 7 + i) * 4);
      disc(g, cx, 14 - Math.floor(hash(v * 3 + i + 1) * 4), r, pal.cloud[0]);
    }
    g.fillStyle = pal.cloud[1]; g.fillRect(2, 15, w - 4, 3);
    g.clearRect(0, 18, w, 2);
    return cv;
  });
}

const scenes = new Map();

export function sceneFor(pal) {
  if (!scenes.has(pal)) {
    scenes.set(pal, {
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
