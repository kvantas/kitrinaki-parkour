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
  D: shade(c, -0.34), w: '#6fc3f0', W: '#d0f0ff', v: '#4a9cd4', k: '#2a2630', g: '#a0a0a8', l: '#fffbd0', r: '#e02828', ...extra,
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
  // door, handle, lights
  for (let y = 11; y <= 16; y++) { g[y][13] = 'd'; g[y][28] = 'd'; }
  g[12][24] = 'g'; g[12][25] = 'g';
  for (let y = 12; y <= 13; y++) { g[y][42] = 'l'; g[y][43] = 'l'; g[y][0] = 'r'; g[y][1] = 'r'; }
  g[15][44] = 'g'; g[16][44] = 'g';
  // a bright highlight along the bonnet and roof line
  for (let x = 3; x < 42; x++) if (g[11][x] === 'y' && x % 7 !== 0) g[11][x] = 'S';
  for (let y = 1; y < 2; y++) for (let x = left(y) + 1; x < right(y) - 2; x++) if (g[y][x] === 'y') g[y][x] = 'S';
  return finishBody(outline(shadePaint(g)), color, {}, CAR_ORIGIN, {
    driver: { x: -4.5, y: -8.5, helmet: '#d83a2a' },
    extras: [['#4a4650', -19, -12, 1, 8], ['#e02828', -19, -13, 2, 2],                      // aerial
      ['#c8ccd4', 21, 1, 3, 2], ['#8a8e98', 21, 3, 3, 1], ['#c8ccd4', -23, 1, 2, 2], ['#8a8e98', -23, 3, 2, 1]],   // bumpers
  });
}

// Volume: the paint of every column goes from light at its top to dark at its bottom, dithered.
// The glass gets a darker lower edge.
function shadePaint(g) {
  for (let x = 0; x < g[0].length; x++) {
    let top = -1;
    for (let y = 0; y < g.length; y++) {
      const c = g[y][x], paint = 'YySd'.includes(c);
      if (paint && top < 0) top = y;
      if (!paint && c !== 'A' && c !== 'a') top = -1;
      if (c === 'w' && g[y + 1]?.[x] !== 'w' && g[y + 1]?.[x] !== 'W') g[y][x] = 'v';
      if (c !== 'Y' && c !== 'd') continue;
      const depth = (y - top) / 9 + ((x + y) & 1 ? 0.05 : -0.05);
      g[y][x] = depth > 1.02 ? 'D' : depth > 0.62 || c === 'd' ? 'd' : depth < 0.2 ? 'y' : 'Y';
    }
  }
  return g;
}

// `extras`: small fittings that stick out of the body ([colour, x, y, w, h] in px from the origin,
// y down); they are decoration only, the collision shape does not include them.
const PAD = { x: 8, y: 12 };
function finishBody(rows, color, extra, origin, { driver, extras = [] }) {
  const body = fromRows(rows.map(r => r.join('')), bodyColors(color, extra));
  const canvas = makeCanvas(body.width + 2 * PAD.x, body.height + PAD.y), g = canvas.getContext('2d');
  const o = { x: origin.x + PAD.x, y: origin.y + PAD.y };
  for (const [col, x, y, w, h] of extras) { g.fillStyle = col; g.fillRect(o.x + x, o.y + y, w, h); }
  g.drawImage(body, PAD.x, PAD.y);
  return {
    canvas, origin: o, driver, width: body.width,
    brake: centroid(rows, 'r', origin), head: centroid(rows, 'l', origin),
  };
}

// --- Driver: the head is drawn over the car, so it can lean and change expression -------------
// h helmet, H its highlight, s skin, k dark, w white, m mouth
const FACES = {
  calm: ['..hhh..', '.hHHhh.', 'hhhhhhh', 'hhssksk', 'hhsssss', '.sssmm.', '..sss..'],
  happy: ['..hhh..', '.hHHhh.', 'hhhhhhh', 'hhssksk', 'hhsssss', '.skwwk.', '..ssm..'],
  scared: ['..hhh..', '.hHHhh.', 'hhhhhhh', 'hhswkwk', 'hhsssss', '.sskkk.', '..skk..'],
};
const SMALL_FACES = {
  calm: ['.hHh.', 'hhhhh', 'hhsks', 'hssss', '.smm.'], happy: ['.hHh.', 'hhhhh', 'hhsks', 'hssss', '.kwk.'], scared: ['.hHh.', 'hhhhh', 'hhwkw', 'hsskk', '.skk.'],
};
function buildFaces(helmet, small) {
  const colors = { h: helmet, H: shade(helmet, 0.45), s: '#f0b890', m: '#b8644c', k: '#2a2630', w: '#ffffff' };
  return Object.fromEntries(Object.entries(small ? SMALL_FACES : FACES).map(([k, rows]) => [k, fromRows(rows, colors)]));
}

// --- Other cars: rasterised from the physics body polygons at 16 px/m, so the sprite fits
// them by construction. A `look` adds the details; ops are painted in order and clipped to the
// body. Coordinates are metres in the car's local frame (+x front, +y up, origin = centre of mass).
// `extras` are fittings outside the body, see finishBody.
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
      ['rect', 'd', -1.1, 0.0, -1.05, 0.34], ['rect', 'l', 1.38, 0.12, 1.5, 0.26], ['rect', 'r', -1.5, 0.12, -1.38, 0.26],
      ['rect', 'k', -0.42, 0.36, -0.38, 1.0], ['rect', 'g', -0.2, 0.2, -0.06, 0.24]],
    extras: [['#20202a', -28, -9, 5, 11], ['#3a3a44', -29, -7, 1, 7], ['#8a8e98', -27, -5, 2, 3],   // spare wheel
      ['#4a4a54', -17, -17, 22, 1], ['#fff4c0', -2, -19, 3, 2], ['#fff4c0', 3, -19, 3, 2], ['#6a5a40', -15, -20, 10, 3], ['#8a7858', -15, -20, 10, 1]],   // roof rack, lamps
  },
  mini: {
    accent: '#2f78b0', helmet: '#f0d020', driver: [-0.2, 0.5, 0.17], window: 0.1, cabin: 1,
    ops: [['rect', 'A', -1.1, -0.2, 1.1, -0.1], ['rect', 'a', -1.1, 0.05, 1.1, 0.1], ['rect', 'l', 1.0, 0.06, 1.1, 0.19], ['rect', 'r', -1.1, 0.06, -1.0, 0.19],
      ['rect', 'g', -0.05, 0.02, 0.08, 0.06], ['rect', 'W', 0.62, 0.2, 0.92, 0.26]],
    extras: [['#f4f8ff', -9, -13, 14, 1], ['#c8ccd4', 17, 0, 2, 2], ['#c8ccd4', -19, 0, 2, 2], ['#20202a', 7, -7, 2, 2]],   // white roof, bumpers, mirror
  },
  agonistiko: {
    accent: '#f4f4f4', helmet: '#f4f4f4', driver: [-0.18, 0.4, 0.14], window: 0.04, cabin: 1,
    ops: [['rect', 'a', -1.7, 0.0, 1.6, 0.06], ['rect', 'A', -1.7, -0.2, 1.7, -0.12], ['rect', 'a', -1.7, 0.2, -1.3, 0.25],
      ['rect', 'l', 1.45, 0.0, 1.62, 0.1], ['rect', 'r', -1.7, 0.05, -1.62, 0.2], ['disc', 'a', -0.75, 0.06, 0.15], ['rect', 'k', -0.8, 0.0, -0.72, 0.14]],
    extras: [['#2a2630', -26, -9, 2, 6], ['#2a2630', -21, -8, 1, 5], ['#e03a30', -29, -11, 11, 2], ['#ff8a7a', -29, -11, 11, 1], ['#2a2630', 24, 2, 6, 1]],   // rear wing, front splitter
  },
  teras: {
    accent: '#f0c020', helmet: '#e0e0e8', driver: [-0.2, 0.86, 0.2], window: 0.1, cabin: 1, chunky: true,
    ops: [['rect', 'A', -1.5, 0.0, 1.5, 0.12], ['rect', 'a', -1.5, 0.3, 1.5, 0.36], ['rect', 'l', 1.38, 0.38, 1.5, 0.52], ['rect', 'r', -1.5, 0.38, -1.38, 0.52],
      ['rect', 'k', 1.3, 0.1, 1.5, 0.2]],
    extras: [['#8a8e98', -16, -22, 2, 16], ['#d8dce4', -16, -22, 1, 16], ['#4a4a54', -17, -23, 4, 1], ['#8a8e98', -12, -20, 2, 14], ['#d8dce4', -12, -20, 1, 14], ['#4a4a54', -13, -21, 4, 1]],   // exhaust stacks
  },
  selinakatos: {
    accent: '#8890a8', helmet: '#f4f4f4', driver: [-0.2, 0.56, 0.2], window: null, cabin: 1, hollow: 0.2,
    ops: [['rect', 'k', -0.5, 0.1, -0.1, 0.3], ['rect', 'A', -1.5, -0.15, 1.5, -0.05], ['rect', 'l', 1.38, -0.05, 1.5, 0.08], ['rect', 'r', -1.5, -0.05, -1.38, 0.08],
      ['rect', 'a', 0.5, -0.05, 1.1, 0.0], ['rect', 'G', -1.3, -0.04, -0.7, 0.06]],
    extras: [['#8890a8', -16, -13, 1, 12], ['#e8ecf8', -20, -17, 2, 8], ['#c0c8dc', -18, -16, 1, 6], ['#8890a8', -17, -14, 1, 2], ['#ff5a50', -22, -14, 2, 1],   // dish
      ['#8890a8', 17, -7, 1, 7], ['#7ae8ff', 16, -9, 3, 2]],   // lamp mast
  },
  baniera: {
    accent: '#4a90d0', helmet: '#7ad0f0', driver: [-0.05, 0.54, 0.2], window: null, cabin: 1,
    ops: [['rect', 'a', -1.15, 0.27, 1.15, 0.35], ['rect', 'A', -1.0, -0.2, 1.0, -0.12], ['disc', 'W', 0.45, 0.1, 0.07], ['disc', 'W', 0.7, 0.18, 0.05], ['disc', 'W', -0.6, 0.12, 0.06],
      ['rect', 'g', -1.05, 0.35, -0.9, 0.5], ['rect', 'l', 1.05, 0.1, 1.15, 0.2], ['rect', 'r', -1.15, 0.1, -1.05, 0.2]],
    extras: [['#a8b0bc', -16, -19, 1, 12], ['#a8b0bc', -16, -20, 6, 1], ['#d8dce4', -12, -19, 4, 2],   // shower
      ['#ffffff', 4, -8, 4, 3], ['#ffffff', 9, -7, 3, 2], ['#d0f0ff', 6, -10, 3, 3], ['#ffffff', -7, -7, 3, 2]],   // foam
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
  // wheel arches
  for (const w of spec.wheels) {
    cells((x, y, X, Y) => { if (g[y][x] !== '.' && g[y][x] !== 'x' && Math.hypot(X - w.x, Y - w.y) * PX < w.radius * PX + 1) g[y][x] = 'k'; });
  }
  // a highlight one pixel below the light top edge, on the paint only
  cells((x, y) => { if (g[y][x] === 'Y' && g[y - 1]?.[x] === 'y' && (x * 5 + y) % 11 > 2) g[y][x] = 'S'; });
  const c = spec.color, [hx, hy, hr] = look.driver;
  return finishBody(outline(shadePaint(g), ch => ch === '.' || ch === 'x'), c,
    { a: look.accent, A: shade(look.accent, -0.3), G: '#d8b048' }, { x: ox, y: oy },
    { driver: { x: hx * PX, y: -hy * PX, helmet: look.helmet, small: hr < 0.18 }, extras: look.extras });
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
    car: body.canvas, carOrigin: body.origin, carWidth: body.width, lights: { brake: body.brake, head: body.head },
    driver: { ...body.driver, faces: buildFaces(body.driver.helmet, body.driver.small) },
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

// The driver's head, on a context whose origin is the car's. lean/bob: px forward / down.
export function drawDriver(ctx, { driver }, face = 'calm', lean = 0, bob = 0) {
  const img = driver.faces[face], half = img.width / 2;
  ctx.drawImage(img, Math.round(driver.x - half) + lean, Math.round(driver.y - half) + bob);
}

// Wheel frame for a body angle (CCW positive): clockwise rolling shows as forward motion.
export function wheelFrame(sprites, angle) {
  const t = ((angle / (Math.PI * 2)) % 1 + 1) % 1;
  return sprites.wheel[Math.round(t * WHEEL_FRAMES) % WHEEL_FRAMES];
}
