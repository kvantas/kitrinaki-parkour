// Terrain: column-by-column ground whose look follows the surface under each column
// (grass, sand, snow, ice, ...), with a world-anchored texture and a 4 px surface band,
// plus loops drawn as thick bands on pillars.

import { groundAt } from '../game/terrain.js';
import { makeCanvas } from './sprites.js';
import { hash } from './hash.js';
import { drawBuried } from './underground.js';

const TILE = 128;
const BAND = 0.9;        // loop band thickness (m)
const PX = 16;

// Per surface: tile colours (fill, dark, light), the 4 surface rows from the top, and `deco`
// that paints surface-specific features into the tile. `bed`: bands that follow the surface
// [from, thickness (px), colour, alpha], such as the gravel under a road. Grass is the world's own dirt and grass.
const LOOKS = {
  sand: { fill: '#e8c47c', dark: '#c9a05c', light: '#f6dc9c', rows: ['#f6dc9c', '#eacb88', '#eacb88', '#c9a05c'], deco: sandDeco },
  snow: { fill: '#b8cce0', dark: '#8fa8c4', light: '#e4f0fc', rows: ['#ffffff', '#ffffff', '#eef6ff', '#c8dcf0'], deco: snowDeco },
  ice: { fill: '#6cb8e0', dark: '#4c94c4', light: '#b4e8fc', rows: ['#e8fcff', '#bff0ff', '#9ae0f8', '#6cb8e0'], deco: iceDeco },
  asphalt: { fill: '#4a4e58', dark: '#34373e', light: '#62666f', rows: ['#7a7e88', '#5a5e68', '#5a5e68', '#34373e'], deco: asphaltDeco,
    bed: [[7, 6, '#7c7468', 0.4], [13, 2, '#1c1e26', 0.5]] },
  rock: { fill: '#7a7a82', dark: '#56565e', light: '#9a9aa2', rows: ['#a8a8b0', '#8a8a92', '#8a8a92', '#56565e'], deco: rockDeco },
  regolith: { fill: '#8a8298', dark: '#625a72', light: '#aaa2b8', rows: ['#bab2c8', '#9a92a8', '#9a92a8', '#625a72'], deco: regolithDeco },
  metal: { fill: '#6c7684', dark: '#454c58', light: '#9aa4b4', rows: ['#c4ccd8', '#8e98a8', '#8e98a8', '#454c58'], deco: metalDeco },
  wood: { fill: '#a06a38', dark: '#744a22', light: '#c48a52', rows: ['#d8a06a', '#b07840', '#b07840', '#744a22'], deco: woodDeco },
  lava: { fill: '#e8501c', dark: '#a82810', light: '#ffc030', rows: ['#fff0a0', '#ffc030', '#ff7a20', '#c43a10'], deco: lavaDeco, frames: 3 },
};
const LAVA_TOP = [['#fff0a0', '#ffc030'], ['#ffd860', '#ff9a28'], ['#ffc030', '#fff0a0']]; // top rows per frame
const GLOW = [[1, 5, 0.38], [5, 9, 0.22], [9, 13, 0.1]];  // heat glow above lava: from, to (px), alpha
const DEPTH = [[12, 0.12], [30, 0.14], [58, 0.16]];       // ground darkening: depth below the top (px), alpha

// Seamless: features are drawn wrapped around the tile edges.
const put = (g, color, x, y, w = 1, h = 1) => {
  for (const ox of [0, -TILE]) for (const oy of [0, -TILE]) { g.fillStyle = color; g.fillRect(x + ox, y + oy, w, h); }
};

function sandDeco(g, l) {
  for (let i = 0; i < 56; i++) {
    const x = Math.floor(hash(i * 5 + 11) * TILE), y = Math.floor(hash(i * 5 + 12) * TILE);
    put(g, l.light, x, y, 5, 1); put(g, l.dark, x + 1, y + 1, 5, 1);
  }
}
function snowDeco(g, l) {
  for (let i = 0; i < 104; i++) put(g, i % 3 ? l.light : '#ffffff', Math.floor(hash(i * 3 + 21) * TILE), Math.floor(hash(i * 3 + 22) * TILE));
}
function iceDeco(g, l) {
  for (let i = 0; i < 24; i++) {
    const x = Math.floor(hash(i * 5 + 31) * TILE), y = Math.floor(hash(i * 5 + 32) * TILE);
    for (let k = 0; k < 4; k++) put(g, k % 2 ? '#ffffff' : l.light, x + k, y - k);
  }
}
function asphaltDeco(g, l) {
  for (let i = 0; i < 160; i++) put(g, i % 2 ? l.light : l.dark, Math.floor(hash(i * 3 + 41) * TILE), Math.floor(hash(i * 3 + 42) * TILE));
}
function rockDeco(g, l) {
  for (let i = 0; i < 34; i++) {
    const x = Math.floor(hash(i * 5 + 51) * TILE), y = Math.floor(hash(i * 5 + 52) * TILE), w = 8 + Math.floor(hash(i + 53) * 8), h = 5 + Math.floor(hash(i + 54) * 5);
    put(g, l.dark, x, y, w, h); put(g, l.fill, x + 1, y + 1, w - 2, h - 2); put(g, l.light, x + 1, y + 1, w - 3, 1);
  }
}
function regolithDeco(g, l) {
  for (let i = 0; i < 20; i++) {
    const x = Math.floor(hash(i * 5 + 61) * TILE), y = Math.floor(hash(i * 5 + 62) * TILE), r = 3 + (i % 3);
    put(g, l.dark, x, y + 1, r * 2, r); put(g, l.light, x, y, r * 2, 1); put(g, l.dark, x + 1, y + 1, r * 2 - 2, 1);
  }
  for (let i = 0; i < 80; i++) put(g, l.light, Math.floor(hash(i * 3 + 66) * TILE), Math.floor(hash(i * 3 + 67) * TILE));
}
function metalDeco(g, l) {
  for (let y = 0; y < TILE; y += 16) put(g, l.dark, 0, y, TILE, 1);
  for (let x = 0; x < TILE; x += 32) put(g, l.dark, x, 0, 1, TILE);
  for (let y = 0; y < TILE; y += 16) for (let x = 0; x < TILE; x += 32) for (const [dx, dy] of [[3, 3], [27, 3], [3, 11], [27, 11]]) { put(g, l.light, x + dx, y + dy, 2, 2); put(g, l.dark, x + dx + 1, y + dy + 1); }
}
function woodDeco(g, l) {
  for (let y = 0; y < TILE; y += 8) {
    put(g, l.dark, 0, y, TILE, 1); put(g, l.light, 0, y + 1, TILE, 1);
    put(g, l.dark, (y * 5 + 13) % TILE, y + 1, 1, 7);
  }
  for (let i = 0; i < 12; i++) put(g, l.dark, Math.floor(hash(i + 71) * TILE), Math.floor(hash(i + 172) * TILE / 8) * 8 + 4, 3, 2);
}
function lavaDeco(g, l, frame) {
  for (let i = 0; i < 72; i++) {
    const x = Math.floor(hash(i * 7 + frame * 131 + 81) * TILE), y = Math.floor(hash(i * 7 + frame * 131 + 82) * TILE);
    put(g, i % 3 ? l.light : l.dark, x, y, 2 + (i % 3), 2);
  }
}

// Tile with speckles from the look's colours and its decoration, derived only from tile coordinates.
function buildTile(l, frame = 0) {
  const cv = makeCanvas(TILE, TILE), g = cv.getContext('2d');
  g.fillStyle = l.fill; g.fillRect(0, 0, TILE, TILE);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const h = hash(y * TILE + x + 77 + frame * 4099);
    if (h < 0.06) { g.fillStyle = l.dark; g.fillRect(x, y, 1, 1); } else if (h > 0.97) { g.fillStyle = l.light; g.fillRect(x, y, 1, 1); }
  }
  l.deco(g, l, frame);
  return cv;
}

// Seamless dirt tile (256 px, so the repeat is hard to spot): speckles, faint strata and small
// pebbles lit from the top left, derived only from tile coordinates. Bigger things: underground.js.
const DIRT = 256;
function buildDirt(ground) {
  const cv = makeCanvas(DIRT, DIRT), g = cv.getContext('2d');
  const dot = (color, x, y, w = 1, h = 1) => {
    g.fillStyle = color;
    for (const ox of [0, -DIRT]) for (const oy of [0, -DIRT]) g.fillRect(x + ox, y + oy, w, h);
  };
  g.fillStyle = ground.fill; g.fillRect(0, 0, DIRT, DIRT);
  for (let i = 0; i < 40; i++) {          // strata: short wavy dark streaks
    const x = Math.floor(hash(i * 4 + 301) * DIRT), y = Math.floor(hash(i * 4 + 302) * DIRT), len = 10 + Math.floor(hash(i * 4 + 303) * 18);
    for (let k = 0; k < len; k++) dot(ground.dark, x + k, y + Math.round(Math.sin(k * 0.35 + i) * 1.2));
  }
  for (let y = 0; y < DIRT; y++) for (let x = 0; x < DIRT; x++) {
    const h = hash(y * DIRT + x + 77);
    if (h < 0.07) dot(ground.dark, x, y);
    else if (h > 0.965) dot(ground.light, x, y);
  }
  for (let i = 0; i < 60; i++) {          // pebbles: dark rim, stone body, light top-left
    const x = Math.floor(hash(i * 3 + 1) * DIRT), y = Math.floor(hash(i * 3 + 2) * DIRT);
    const w = 1 + Math.floor(hash(i * 3 + 3) * 3), h = Math.max(2, w - 1 - (i % 2));
    dot(ground.dark, x, y + 1, w + 2, h); dot(ground.dark, x + 1, y, w, h + 2);
    dot(ground.stone, x + 1, y + 1, w, h);
    dot(ground.light, x + 1, y + 1, Math.max(1, w - 2), 1);
  }
  return cv;
}

const patterns = new WeakMap();
function dirtPattern(ctx, ground) {
  let p = patterns.get(ground);
  if (!p) { p = ctx.createPattern(buildDirt(ground), 'repeat'); patterns.set(ground, p); }
  return p;
}

// Fill patterns of the non-grass surfaces (lava has one per animation frame).
const surfacePatterns = {};
function surfacePattern(ctx, name, frame) {
  const key = LOOKS[name].frames ? `${name}${frame}` : name;
  return surfacePatterns[key] ??= ctx.createPattern(buildTile(LOOKS[name], frame), 'repeat');
}

const tops = new Float32Array(384);
const surfs = new Array(384);
const hcol = new Float32Array(384);   // hash of each column's world x, once per frame
const origin = new DOMMatrix();       // reused pattern transform
const groundLines = new WeakMap();    // terrain → its 'ground' polylines

// `buried`: surface name → things lying in it (a scene's, see parallax.js).
// Returns the y of the ground's top in every screen column (Infinity over pits).
export function drawGround(ctx, run, pal, view, t = 0, buried = null) {
  const { W, H, camPxX, camPxY } = view;
  const { ground, grass } = pal;
  const frame = Math.floor(t * 4) % 3;
  tops.fill(Infinity);

  // Screen y and surface of the ground in every column (min over all ground lines).
  for (const line of run.terrain.polylines) {
    if (line.kind !== 'ground') continue;
    if (line[line.length - 1].x * PX < camPxX - W / 2 || line[0].x * PX > camPxX + W / 2) continue;
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1];
      if (b.x <= a.x) continue;
      const c0 = Math.max(0, Math.ceil(a.x * PX - camPxX + W / 2 - 0.5));
      const c1 = Math.min(W - 1, Math.floor(b.x * PX - camPxX + W / 2 - 0.5));
      for (let c = c0; c <= c1; c++) {
        const wx = (camPxX + c + 0.5 - W / 2) / PX;
        const y = Math.round(H / 2 - (a.y + (b.y - a.y) * (wx - a.x) / (b.x - a.x)) * PX + camPxY);
        if (y < tops[c]) { tops[c] = y; surfs[c] = b.s; }
      }
    }
  }

  // Beyond the start and end walls the ground is a solid cliff of the level's surface.
  let lines = groundLines.get(run.terrain);
  if (!lines) groundLines.set(run.terrain, lines = run.terrain.polylines.filter(l => l.kind === 'ground'));
  const first = lines[0], last = lines[lines.length - 1];
  for (let c = 0; c < W; c++) {
    const wx = (camPxX + c + 0.5 - W / 2) / PX;
    if (wx < first[0].x) { tops[c] = -10; surfs[c] = first[1].s; }       // just above the screen
    else if (wx > last[last.length - 1].x) { tops[c] = -10; surfs[c] = last[last.length - 2].s; }
  }

  // Body: the pattern of each column's surface.
  const dirt = dirtPattern(ctx, ground);
  origin.e = W / 2 - camPxX; origin.f = H / 2 + camPxY;
  let current = null, x0 = 0, runTop = 0, runPat = null;   // consecutive columns with the same top and pattern are one rect
  for (let c = 0; c <= W; c++) {
    const top = c < W && tops[c] < H ? tops[c] : Infinity;
    const pat = top === Infinity ? null : LOOKS[surfs[c]] ? surfacePattern(ctx, surfs[c], frame) : dirt;
    if (c > x0 && (pat !== runPat || top !== runTop)) {
      if (runPat) {
        if (runPat !== current) { current = runPat; runPat.setTransform?.(origin); ctx.fillStyle = runPat; }
        ctx.fillRect(x0, runTop + 3, c - x0, H - runTop);
      }
      x0 = c;
    }
    if (c === x0) { runTop = top; runPat = pat; }
  }

  if (buried) drawBuried(ctx, run.terrain, buried, pal, view);

  // Cliff faces next to pits and risers.
  for (let c = 0; c < W; c++) {
    const top = tops[c];
    if (top >= H) continue;
    if (tops[c - 1] - top > 3 || tops[c + 1] - top > 3 || (c > 0 && tops[c - 1] === Infinity) || (c < W - 1 && tops[c + 1] === Infinity)) {
      ctx.fillStyle = (LOOKS[surfs[c]] ?? ground).dark;
      ctx.fillRect(c, top + 3, 1, H);
    }
  }

  // Bands that follow the surface: topsoil, the gravel under a road.
  for (let c = 0; c < W; c++) {
    const bed = tops[c] < H && (LOOKS[surfs[c]] ?? ground).bed;
    if (bed) for (const [d, h, color, alpha] of bed) {
      const wobble = hash((camPxX + c) >> 2) > 0.5 ? 1 : 0;
      ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillRect(c, tops[c] + d + wobble, 1, h);
    }
  }

  // Depth: the ground darkens in dithered steps below the surface, so it reads as lit from above.
  ctx.fillStyle = pal.shadow ?? '#1a1024';
  for (const [d, alpha] of DEPTH) {
    ctx.globalAlpha = alpha;
    let x0 = 0, runTop = Infinity;
    for (let c = 0; c <= W; c++) {
      const top = c < W && tops[c] < H && surfs[c] !== 'lava' ? tops[c] : Infinity;
      if (top !== runTop) {
        if (runTop < H) ctx.fillRect(x0, runTop + d + 1, c - x0, H);
        x0 = c; runTop = top;
      }
      if (top < H && (c & 1)) ctx.fillRect(c, top + d, 1, 1);   // dithered edge
    }
  }
  ctx.globalAlpha = 1;

  // Surface band: 4 rows from the top, the last one ragged. Same-coloured neighbours share a rect.
  for (let c = 0; c < W; c++) hcol[c] = hash(camPxX + c);
  const grassRows = [grass.top, grass.mid, grass.mid, grass.edge];
  for (let dy = 0; dy < 4; dy++) {
    let x0 = 0, runTop = 0, runColor = null;
    for (let c = 0; c <= W; c++) {
      let color = null;
      const top = c < W ? tops[c] : Infinity;
      if (top < H && !(dy === 3 && hcol[c] > 0.55)) {
        const look = LOOKS[surfs[c]];
        color = look ? (surfs[c] === 'lava' && dy < 2 ? LAVA_TOP[frame][(hcol[c] > 0.5 ? dy : 1 - dy)] : look.rows[dy]) : grassRows[dy];
      }
      if (c > x0 && (color !== runColor || top !== runTop)) {
        if (runColor) { ctx.fillStyle = runColor; ctx.fillRect(x0, runTop + dy, c - x0, 1); }
        x0 = c;
      }
      if (c === x0) { runTop = top; runColor = color; }
    }
  }
  for (let c = 0; c < W; c++) {
    const top = tops[c];
    if (top >= H) continue;
    const wx = camPxX + c;
    if (!LOOKS[surfs[c]]) { // grass blades of 1-3 px and, in some worlds, flowers
      const h = hash(wx + 9000);
      if (pal.flowers && h < 0.022) {
        ctx.fillStyle = grass.mid; ctx.fillRect(c, top - 2, 1, 2);
        ctx.fillStyle = pal.flowers[Math.floor(hash(wx + 9100) * pal.flowers.length)]; ctx.fillRect(c, top - 3, 1, 1);
      } else if (pal.blades !== false && h < 0.3) {
        const len = h < 0.06 ? 3 : h < 0.14 ? 2 : 1;
        ctx.fillStyle = grass.mid; ctx.fillRect(c, top - len, 1, len);
        ctx.fillStyle = grass.top; ctx.fillRect(c, top - len, 1, 1);
      }
    } else if (surfs[c] === 'lava') {
      if (hash(wx * 7 + frame * 313) < 0.12) { ctx.fillStyle = '#ffe070'; ctx.fillRect(c, top - 1, 1 + (wx & 1), 1); }
      ctx.fillStyle = '#ff8a30';
      for (const [from, to, alpha] of GLOW) { ctx.globalAlpha = alpha; ctx.fillRect(c, top - to + (hash(wx + frame * 17) > 0.7 ? 1 : 0), 1, to - from); }
      ctx.globalAlpha = 1;
    } else if (pal.weather === 'rain' && hash((wx >> 4) + 9500) < 0.4) {   // puddles mirror the sky and shimmer
      ctx.fillStyle = hash(wx * 3 + Math.floor(t * 4) * 71) > 0.8 ? '#ffe8c8' : pal.puddle;
      ctx.fillRect(c, top, 1, 1);
    }
  }
  return tops;
}

export function drawLoops(ctx, run, pal, view) {
  const { W, H, camPxX, camPxY } = view;
  const sx = x => Math.round(x * PX) - camPxX + W / 2;
  const sy = y => Math.round(H / 2 - y * PX + camPxY);
  const { ground, grass } = pal;

  // Support posts under the sides of each loop.
  for (const l of run.terrain.loops) {
    if (Math.abs(l.x * PX - camPxX) > W / 2 + (l.r + 2) * PX) continue;
    for (const side of [-1, 1]) {
      const px = l.x + side * (l.r + BAND / 2), gy = groundAt(run.terrain, px).y;
      if (gy === -Infinity) continue;
      const x = sx(px) - 6, top = sy(l.y), bottom = sy(gy);
      ctx.fillStyle = ground.dark; ctx.fillRect(x, top, 12, bottom - top + 2);
      ctx.fillStyle = ground.fill; ctx.fillRect(x + 2, top, 8, bottom - top + 2);
      ctx.fillStyle = ground.light; ctx.fillRect(x + 2, top, 2, bottom - top + 2);
      ctx.fillStyle = ground.dark;
      for (let y = top + 10; y < bottom; y += 14) ctx.fillRect(x + 2, y, 8, 2);
    }
  }

  ctx.fillStyle = dirtPattern(ctx, ground);
  ctx.strokeStyle = ground.dark;
  ctx.lineWidth = 1;
  for (const line of run.terrain.polylines) {
    if (line.kind !== 'loop') continue;
    const l = run.terrain.loops.find(k => Math.abs(Math.hypot(line[0].x - k.x, line[0].y - k.y) - k.r) < 1e-3);
    if (!l || Math.abs(l.x * PX - camPxX) > W / 2 + (l.r + 2) * PX) continue;
    ctx.beginPath();
    line.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y))));
    for (let i = line.length - 1; i >= 0; i--) {
      const p = line[i], d = Math.hypot(p.x - l.x, p.y - l.y);
      const k = (d + BAND) / d;
      ctx.lineTo(sx(l.x + (p.x - l.x) * k), sy(l.y + (p.y - l.y) * k));
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();   // riding surface on the inside
    line.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y))));
    ctx.strokeStyle = grass.mid; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = ground.dark; ctx.lineWidth = 1;
  }
}

// Soft shadow of the car on the ground under it, from the column tops of this frame's drawGround.
// It shrinks and fades as the car rises, and is left out where the ground is above the car.
const SHADOW_RANGE = 120;   // px of height over which the shadow fades out
export function drawShadow(ctx, sx, sy, halfW) {
  ctx.fillStyle = '#000';
  for (let c = Math.max(0, sx - halfW); c <= Math.min(tops.length - 1, sx + halfW); c++) {
    const top = tops[c], h = top - sy;
    if (!(top < 1e9) || h < -4 || h > SHADOW_RANGE) continue;
    const k = 1 - Math.max(0, h) / SHADOW_RANGE, edge = Math.abs(c - sx) / (halfW * (0.55 + 0.45 * k));
    if (edge > 1) continue;
    ctx.globalAlpha = Math.round((edge > 0.75 ? 0.14 : 0.28) * k * 20) / 20;
    ctx.fillRect(c, top, 1, edge > 0.75 ? 1 : 2);
  }
  ctx.globalAlpha = 1;
}
