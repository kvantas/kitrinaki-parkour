// Procedural pixel-art sprites, pre-rendered once to offscreen canvases.
// Pixel maps are arrays of strings; each character is a key into a colour map.

export function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Draw rows of characters ('.' = transparent) with a char → colour map.
export function fromRows(rows, colors) {
  const cv = makeCanvas(rows[0].length, rows.length);
  const g = cv.getContext('2d');
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = colors[row[x]];
      if (!col) continue;
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }
  });
  return cv;
}

// Lighten (f > 0) or darken (f < 0) a #rrggbb colour.
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => {
    const v = (n >> s) & 255;
    return Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f));
  };
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

// --- Car body -------------------------------------------------------------
// 45×19 px, origin (22, 14): chassis box and cabin of src/cars/specs.js at 16 px/m.
export const CAR_ORIGIN = { x: 22, y: 14 };
const WHEEL_X = [6, 38], WHEEL_Y = 18.8; // wheel-arch centres in sprite pixel-edge coordinates

function buildCar(color) {
  const W = 45, H = 19;
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  const left = r => Math.round(11 - 3 * r / 9), right = r => Math.round(27 + 5 * r / 9);

  for (let y = 0; y < 10; y++) for (let x = left(y); x <= right(y); x++) g[y][x] = y === 1 ? 'y' : 'Y';
  for (let y = 10; y < 19; y++) for (let x = 0; x < W; x++) {
    const corner = (y === 10 && (x < 2 || x > 41)) || (y === 18 && (x < 1 || x > 43));
    if (!corner) g[y][x] = y === 11 ? 'y' : y >= 16 ? 'd' : 'Y';
  }
  // wheel arches
  for (const wx of WHEEL_X) for (let y = 11; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y][x] !== '.' && Math.hypot(x + 0.5 - wx, y + 0.5 - WHEEL_Y) < 7.5) g[y][x] = 'k';
  }
  // window with a diagonal glint
  for (let y = 2; y <= 8; y++) for (let x = left(y) + 2; x <= right(y) - 2; x++) g[y][x] = (x + y) % 9 === 0 ? 'W' : 'w';
  // driver: red helmet, dark visor, face
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    if (Math.hypot(dx, dy) > 3.3) continue;
    g[5 + dy][17 + dx] = dy < 0 || dx < -1 ? 'h' : dy === 0 && dx >= 1 ? 'k' : 's';
  }
  // door, handle, lights
  for (let y = 11; y <= 16; y++) { g[y][13] = 'd'; g[y][28] = 'd'; }
  g[12][24] = 'g'; g[12][25] = 'g';
  for (let y = 12; y <= 13; y++) { g[y][42] = 'l'; g[y][43] = 'l'; g[y][0] = 'r'; g[y][1] = 'r'; }
  g[15][44] = 'g'; g[16][44] = 'g';
  // outline = any pixel touching transparency
  const out = g.map(r => [...r]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y][x] === '.') continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if ((g[y + dy]?.[x + dx] ?? '.') === '.') out[y][x] = 'o';
    }
  }
  return fromRows(out.map(r => r.join('')), {
    Y: color, y: shade(color, 0.4), d: shade(color, -0.2), o: shade(color, -0.65),
    w: '#6fc3f0', W: '#d0f0ff', h: '#d83a2a', s: '#f0b890', k: '#2a2630', g: '#a0a0a8', l: '#fffbd0', r: '#e02828',
  });
}

// --- Wheel: 24 rotation frames drawn per pixel so every angle is clean -------
export const WHEEL_SIZE = 14;
const WHEEL_FRAMES = 24;

function buildWheelFrame(i) {
  const cv = makeCanvas(WHEEL_SIZE, WHEEL_SIZE), g = cv.getContext('2d');
  const phase = i / WHEEL_FRAMES * Math.PI * 2, c = WHEEL_SIZE / 2;
  for (let y = 0; y < WHEEL_SIZE; y++) for (let x = 0; x < WHEEL_SIZE; x++) {
    const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy);
    if (d > 6.6) continue;
    const a = Math.atan2(dy, dx) + phase;         // screen angle, wheel turned by `phase`
    let col;
    if (d > 6.0) col = '#0e0e12';                 // tyre outline
    else if (d > 4.3) col = Math.floor(a / (Math.PI / 5) + 100) % 2 ? '#2a2a32' : '#3a3a44'; // tread lugs
    else if (d < 1.5) col = '#e8eaf0';            // hub
    else {
      col = '#c4c8d0';                            // rim
      const k = ((a % (Math.PI * 2 / 5)) + Math.PI * 2 / 5) % (Math.PI * 2 / 5);
      const spoke = Math.min(k, Math.PI * 2 / 5 - k) * d < 0.9;
      if (spoke) col = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.6 ? '#ff5a3c' : '#6a7080';
    }
    g.fillStyle = col;
    g.fillRect(x, y, 1, 1);
  }
  return cv;
}

// --- Coin: 6 spin frames ----------------------------------------------------
function buildCoinFrame(i) {
  const rx = [5, 4, 2.2, 1, 2.2, 4][i], cv = makeCanvas(12, 12), g = cv.getContext('2d');
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
    const dx = (x + 0.5 - 6) / (rx + 0.6), dy = (y + 0.5 - 6) / 5.6, d = Math.hypot(dx, dy);
    if (d > 1) continue;
    let col = '#ffd21f';
    if (d > 0.78) col = '#a86a00';
    else if (d < 0.5 && rx > 3 && dy > -0.25 && dy < 0.3 && dx > -0.3 && dx < 0.3) col = '#c88a10';
    else if (dx + dy < -0.7) col = '#fff08a';
    g.fillStyle = col;
    g.fillRect(x, y, 1, 1);
  }
  return cv;
}

// --- Flags: waving cloth, 3 frames × (white | green) -------------------------
function buildFlagCloth(color, frame) {
  const cv = makeCanvas(15, 12), g = cv.getContext('2d');
  for (let x = 0; x < 14; x++) {
    const off = Math.round(Math.sin(x * 0.7 - frame * 2.1) * 1.2 * (x / 13)) + 1;
    g.fillStyle = '#2a2630'; g.fillRect(x, off, 1, 9);
    g.fillStyle = color; g.fillRect(x, off + 1, 1, 7);
    g.fillStyle = x % 5 === 0 ? color : shade(color, -0.18); g.fillRect(x, off + 6, 1, 2);
  }
  g.fillStyle = '#2a2630'; g.fillRect(14, 3, 1, 7);
  return cv;
}

// --- Finish banner: 64×12 checkered strip ------------------------------------
function buildBanner() {
  const cv = makeCanvas(64, 12), g = cv.getContext('2d');
  g.fillStyle = '#111'; g.fillRect(0, 0, 64, 12);
  for (let i = 0; i < 15; i++) for (let j = 0; j < 2; j++) {
    g.fillStyle = (i + j) % 2 ? '#fff' : '#111';
    g.fillRect(2 + i * 4, 2 + j * 4 + 0, 4, 4);
  }
  g.fillStyle = '#fff'; g.fillRect(2, 10, 60, 1);
  return cv;
}

const cache = new Map();

export function getSprites(carColor) {
  if (cache.has(carColor)) return cache.get(carColor);
  const s = {
    car: buildCar(carColor),
    wheel: Array.from({ length: WHEEL_FRAMES }, (_, i) => buildWheelFrame(i)),
    coin: Array.from({ length: 6 }, (_, i) => buildCoinFrame(i)),
    flag: {
      white: [0, 1, 2].map(f => buildFlagCloth('#f4f4f4', f)),
      green: [0, 1, 2].map(f => buildFlagCloth('#3ad04a', f)),
    },
    banner: buildBanner(),
  };
  cache.set(carColor, s);
  return s;
}

// Wheel frame for a body angle (CCW positive): clockwise rolling shows as forward motion.
export function wheelFrame(sprites, angle) {
  const t = ((angle / (Math.PI * 2)) % 1 + 1) % 1;
  return sprites.wheel[Math.round(t * WHEEL_FRAMES) % WHEEL_FRAMES];
}
