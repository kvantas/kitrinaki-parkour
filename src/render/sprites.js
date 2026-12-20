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

const PX = 16;

// Selective outline: pixels on the lower and side edges get the darkest tone ('o'), those that
// only face the sky a softer one ('O'), so the body reads as lit from above.
function outline(g, empty = c => c === '.') {
  const H = g.length, W = g[0].length;
  const out = g.map(r => r.map(c => (empty(c) ? '.' : c)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (empty(g[y][x])) continue;
    const open = (dx, dy) => empty(g[y + dy]?.[x + dx] ?? '.');
    if (open(0, 1) || open(1, 0) || open(-1, 0)) out[y][x] = 'o';
    else if (open(0, -1)) out[y][x] = 'O';
  }
  return out;
}

// Centre of the pixels drawn with `ch`, relative to the sprite origin (null if none).
function centroid(rows, ch, origin) {
  let n = 0, sx = 0, sy = 0;
  rows.forEach((r, y) => r.forEach((c, x) => { if (c === ch) { n++; sx += x + 0.5; sy += y + 0.5; } }));
  return n ? { x: sx / n - origin.x, y: sy / n - origin.y } : null;
}

// Body colours shared by every car: shading of the paint plus glass, driver and trim.
const bodyColors = (c, extra = {}) => ({
  Y: c, y: shade(c, 0.4), S: shade(c, 0.7), d: shade(c, -0.2), o: shade(c, -0.65), O: shade(c, -0.42),
  w: '#6fc3f0', W: '#d0f0ff', h: '#d83a2a', s: '#f0b890', k: '#2a2630', g: '#a0a0a8', l: '#fffbd0', r: '#e02828', ...extra,
});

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
  // a bright highlight along the bonnet and roof line
  for (let x = 3; x < 42; x++) if (g[11][x] === 'y' && x % 7 !== 0) g[11][x] = 'S';
  for (let y = 1; y < 2; y++) for (let x = left(y) + 1; x < right(y) - 2; x++) if (g[y][x] === 'y') g[y][x] = 'S';
  return finishBody(outline(g), color, {}, CAR_ORIGIN);
}

function finishBody(rows, color, extra, origin) {
  return {
    canvas: fromRows(rows.map(r => r.join('')), bodyColors(color, extra)),
    origin, brake: centroid(rows, 'r', origin), head: centroid(rows, 'l', origin),
  };
}

// --- Other cars: rasterised from the physics body polygons at 16 px/m, so the sprite fits
// them by construction. A `look` adds the details; ops are painted in order and clipped to the
// body. Coordinates are metres in the car's local frame (+x front, +y up, origin = centre of mass).
const area2 = v => v.reduce((a, p, i) => a + p.x * v[(i + 1) % v.length].y - v[(i + 1) % v.length].x * p.y, 0);
// Point inside a convex polygon, at least `margin` metres from every edge.
function inside(verts, x, y, margin = 0) {
  const sign = Math.sign(area2(verts));
  return verts.every((p, i) => {
    const q = verts[(i + 1) % verts.length];
    return sign * ((q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x)) / Math.hypot(q.x - p.x, q.y - p.y) >= margin;
  });
}

const shapeTests = {
  rect: (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1,
  disc: (cx, cy, r) => (x, y) => Math.hypot(x - cx, y - cy) <= r,
};

const LOOKS = {
  tzip: {
    accent: '#3c4c1c', helmet: '#e8a020', driver: [-0.4, 0.66, 0.2], window: 0.1, cabin: 1,
    ops: [['rect', 'A', -1.5, -0.25, 1.5, -0.1], ['rect', 'A', -1.25, 0.9, 0.45, 1.0], ['rect', 'k', 1.4, -0.2, 1.5, 0.0],
      ['rect', 'd', -1.1, 0.0, -1.05, 0.34], ['rect', 'l', 1.38, 0.12, 1.5, 0.26], ['rect', 'r', -1.5, 0.12, -1.38, 0.26]],
  },
  mini: {
    accent: '#2f78b0', helmet: '#f0d020', driver: [-0.2, 0.5, 0.17], window: 0.1, cabin: 1,
    ops: [['rect', 'A', -1.1, -0.2, 1.1, -0.1], ['rect', 'a', -1.1, 0.05, 1.1, 0.1], ['rect', 'l', 1.0, 0.06, 1.1, 0.19], ['rect', 'r', -1.1, 0.06, -1.0, 0.19]],
  },
  agonistiko: {
    accent: '#f4f4f4', helmet: '#f4f4f4', driver: [-0.18, 0.46, 0.14], window: 0.04, cabin: 1,
    ops: [['rect', 'a', -1.7, 0.0, 1.6, 0.06], ['rect', 'A', -1.7, -0.2, 1.7, -0.12], ['rect', 'a', -1.7, 0.2, -1.3, 0.25],
      ['rect', 'l', 1.45, 0.0, 1.62, 0.1], ['rect', 'r', -1.7, 0.05, -1.62, 0.2]],
  },
  teras: {
    accent: '#f0c020', helmet: '#e0e0e8', driver: [-0.2, 0.86, 0.2], window: 0.1, cabin: 1, chunky: true,
    ops: [['rect', 'A', -1.5, 0.0, 1.5, 0.12], ['rect', 'a', -1.5, 0.3, 1.5, 0.36], ['rect', 'l', 1.38, 0.38, 1.5, 0.52], ['rect', 'r', -1.5, 0.38, -1.38, 0.52],
      ['rect', 'k', 1.3, 0.1, 1.5, 0.2]],
  },
  selinakatos: {
    accent: '#8890a8', helmet: '#f4f4f4', driver: [-0.2, 0.56, 0.2], window: null, cabin: 1, hollow: 0.2,
    ops: [['rect', 'k', -0.5, 0.1, -0.1, 0.3], ['rect', 'A', -1.5, -0.15, 1.5, -0.05], ['rect', 'l', 1.38, -0.05, 1.5, 0.08], ['rect', 'r', -1.5, -0.05, -1.38, 0.08],
      ['rect', 'a', 0.5, -0.05, 1.1, 0.0]],
  },
  baniera: {
    accent: '#4a90d0', helmet: '#7ad0f0', driver: [-0.05, 0.54, 0.2], window: null, cabin: 1,
    ops: [['rect', 'a', -1.15, 0.27, 1.15, 0.35], ['rect', 'A', -1.0, -0.2, 1.0, -0.12], ['disc', 'W', 0.45, 0.1, 0.07], ['disc', 'W', 0.7, 0.18, 0.05], ['disc', 'W', -0.6, 0.12, 0.06],
      ['rect', 'g', -1.05, 0.35, -0.9, 0.5], ['rect', 'l', 1.05, 0.1, 1.15, 0.2], ['rect', 'r', -1.15, 0.1, -1.05, 0.2]],
  },
};

function buildCarFrom(spec) {
  const look = LOOKS[spec.id];
  const pts = spec.body.flat();
  const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
  const minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));
  const ox = Math.round(-minX * PX), oy = Math.round(maxY * PX);
  const W = ox + Math.round(maxX * PX), H = oy + Math.round(-minY * PX);
  const mx = px => (px + 0.5 - ox) / PX, my = py => (oy - py - 0.5) / PX;
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  const cells = f => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f(x, y, mx(x), my(y)); };

  cells((x, y, X, Y) => { if (spec.body.some(b => inside(b, X, Y))) g[y][x] = 'Y'; });
  // light top edge, dark underside
  cells((x, y) => {
    if (g[y][x] !== 'Y') return;
    if ((g[y - 1]?.[x] ?? '.') === '.') g[y][x] = 'y';
    else if ((g[y + 2]?.[x] ?? '.') === '.') g[y][x] = 'd';
  });
  const cabin = spec.body[look.cabin];
  if (look.window != null) {
    cells((x, y, X, Y) => { if (inside(cabin, X, Y, look.window)) g[y][x] = (x + y) % 9 === 0 ? 'W' : 'w'; });
  }
  if (look.hollow) cells((x, y, X, Y) => { if (inside(cabin, X, Y, look.hollow)) g[y][x] = 'x'; });
  for (const [kind, ch, ...a] of look.ops) {
    const test = shapeTests[kind](...a);
    cells((x, y, X, Y) => { if (g[y][x] !== '.' && test(X, Y)) g[y][x] = ch; });
  }
  // driver: helmet, dark visor, face (same look as the Kitrinaki driver)
  const [hx, hy, hr] = look.driver, r = hr * PX + 0.3;
  cells((x, y, X, Y) => {
    const dx = X - hx, dy = (Y - hy) * -1, d = Math.hypot(dx, dy) * PX;
    if (d > r || g[y][x] === '.') return;
    g[y][x] = dy < 0 || dx * PX < -r / 3 ? 'h' : dy < r / 3 && dx * PX >= r / 3 ? 'k' : 's';
  });
  // wheel arches
  for (const w of spec.wheels) {
    cells((x, y, X, Y) => { if (g[y][x] !== '.' && g[y][x] !== 'x' && Math.hypot(X - w.x, Y - w.y) * PX < w.radius * PX + 1) g[y][x] = 'k'; });
  }
  // a highlight one pixel below the light top edge, on the paint only
  cells((x, y) => { if (g[y][x] === 'Y' && g[y - 1]?.[x] === 'y' && (x * 5 + y) % 11 > 2) g[y][x] = 'S'; });
  const c = spec.color;
  return finishBody(outline(g, ch => ch === '.' || ch === 'x'), c,
    { a: look.accent, A: shade(look.accent, -0.3), h: look.helmet }, { x: ox, y: oy });
}

// --- Wheel: 24 rotation frames per radius, drawn per pixel so every angle is clean ----
const WHEEL_FRAMES = 24;

function buildWheelFrame(i, R, chunky) {
  const size = 2 * Math.ceil(R), c = size / 2;
  const cv = makeCanvas(size, size), g = cv.getContext('2d');
  const phase = i / WHEEL_FRAMES * Math.PI * 2;
  const lugs = 2 * Math.round(R * 0.7), treadIn = R * (chunky ? 0.55 : 0.65);
  const seg = Math.PI / (lugs / 2), spokeW = 0.9 * R / 6.6, fifth = Math.PI * 2 / 5;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy);
    if (d > R) continue;
    const a = Math.atan2(dy, dx) + phase;         // screen angle, wheel turned by `phase`
    const lug = Math.floor(a / seg + 100) % 2;
    let col;
    if (d > R - 0.6) col = chunky && lug ? '#3c3c46' : '#0e0e12'; // tyre outline (knobbly on the monster)
    else if (d > treadIn) col = lug ? (chunky ? '#1c1c22' : '#2a2a32') : (chunky ? '#44444e' : '#3a3a44'); // tread lugs
    else if (d < R * 0.23) col = '#e8eaf0';       // hub
    else {
      col = '#c4c8d0';                            // rim
      const k = ((a % fifth) + fifth) % fifth;
      if (Math.min(k, fifth - k) * d < spokeW) col = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.6 ? '#ff5a3c' : '#6a7080';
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

// Sprites for a car spec (cached by car id): body + its origin, wheel frames, and the shared extras.
export function getSprites(spec) {
  if (cache.has(spec.id)) return cache.get(spec.id);
  const body = spec.id === 'kitrinaki' ? buildCar(spec.color) : buildCarFrom(spec);
  const R = spec.wheels[0].radius * PX + 0.2;
  const s = {
    car: body.canvas, carOrigin: body.origin, lights: { brake: body.brake, head: body.head },
    wheel: Array.from({ length: WHEEL_FRAMES }, (_, i) => buildWheelFrame(i, R, !!LOOKS[spec.id]?.chunky)),
    coin: Array.from({ length: 6 }, (_, i) => buildCoinFrame(i)),
    flag: {
      white: [0, 1, 2].map(f => buildFlagCloth('#f4f4f4', f)),
      green: [0, 1, 2].map(f => buildFlagCloth('#3ad04a', f)),
    },
    banner: buildBanner(),
  };
  cache.set(spec.id, s);
  return s;
}

// Wheel frame for a body angle (CCW positive): clockwise rolling shows as forward motion.
export function wheelFrame(sprites, angle) {
  const t = ((angle / (Math.PI * 2)) % 1 + 1) % 1;
  return sprites.wheel[Math.round(t * WHEEL_FRAMES) % WHEEL_FRAMES];
}
