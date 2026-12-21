// World 5, Φεγγάρι: terraced crater walls under a black sky, a cratered plain with a moon base,
// a lander and a rocket, a boulder field with a parked rover. No air, so no haze: only lit and shadow.
// See parallax.js for what a scene is made of.

import { TAU, W, bayer, blob, clamp01, glow, hexRgb, mixHex, mixRgb, mod, noise, rect } from '../pixels.js';
import { hash } from '../hash.js';

const wave = (x, P, k, ph) => Math.sin(TAU * k * x / P + ph);
const LAMP = '#a8e8ff', RED = '#ff5a60';

// ── far: rounded mountains behind broad terraced craters ──
// A rounded mountain: a slanting ridge splits it into a lit and a shadow side.
function massif(g, [cx, half, tall], base, [dark, fill, lit, rim], sunDir) {
  for (let x = cx - half; x <= cx + half; x++) {
    const u = (x - cx) / half, top = Math.round(base - tall * Math.pow(1 - u * u, 1.4) - 3 * noise(x - cx, 0, 11, tall) * (1 - u * u));
    for (let y = top; y < base; y++) {
      const dy = y - (base - tall), side = (x - cx + sunDir * (dy * 0.55 - 8 * noise(y, 0, 9, half) + 4)) * sunDir;
      const spur = mod(x - cx - sunDir * dy + 9 * noise(x, y, 13, 7), 37) < 5 && dy > 9;
      rect(g, y === top && side > -6 ? rim : side > 0 ? (spur ? fill : lit) : spur ? dark : fill, x, y);
    }
  }
}

// A crater seen from a little above: far rim, the inside with its shadow, near rim, terraced flanks.
function walls(g, [cx, R, flank, rimY, a, b], base, [dark, fill, lit, rim], sunDir) {
  const deep = mixHex(dark, '#0c0818', 0.45);
  for (let x = cx - R - flank; x <= cx + R + flank; x++) {
    const d = x - cx, out = (Math.abs(d) - R) / flank, in_ = Math.sqrt(Math.max(0, 1 - (d / R) ** 2));
    const jag = Math.round(2 * noise(d + R, 0, 7, rimY) - 1);
    const far = out > 0 ? Math.round(rimY + (base - rimY) * Math.pow(out, 0.75)) + jag : Math.round(rimY - a * in_) + jag;
    const near = out > 0 ? far : Math.round(rimY + b * in_ + jag * 0.5), sun = d * sunDir;
    for (let y = far; y < base; y++) {
      let c;
      if (y < near) {                                               // inner wall: the side facing the sun is bright
        const step = mod(y - far + 2 * noise(x, 0, 17, 3), 5) < 1;
        const q = sun + (y - rimY) * 1.8 + 6 * noise(x, y, 6, 5) - 3;  // the shadow's edge slants across the bowl
        c = q < -R * 0.12 ? (step ? fill : lit) : q < R * 0.16 ? fill : step ? dark : deep;
        if (y === far) c = sun < R * 0.6 ? rim : lit;
      } else {
        const t = y - near, ledge = mod(t + 3 * noise(x, y, 19, 11), 9);
        const facing = sun - t * 0.6 + 14 * noise(x, y, 15, 23) - 3 > (out > 0 ? 0 : R * 0.45);
        c = facing ? lit : fill;
        if (t > 3 && ledge < 2) c = facing ? fill : dark; else if (t > 3 && ledge < 3) c = facing ? lit : fill;
        if (!facing && out > 0 && d * sunDir < 0 && mod(x + y * sunDir, 29) < 4) c = dark;   // gullies
        if (t === 0) c = sun > -R * 0.4 ? rim : lit;
        if (t > 8 && bayer(x, y) < clamp01((t - 8) / 26)) c = mixHex(c, fill, 0.6);
      }
      rect(g, c, x, y);
    }
  }
}

const BACK = 92, FRONT = 100;
function paintFar(k) {
  const { g, P, h, pal, sunDir } = k, { fill, top } = pal.far, sky = pal.sky[1];
  const tones = (f, r) => [mixHex(f, '#140c28', 0.3), f, mixHex(f, r, 0.55), r];
  const back = tones(mixHex(fill, sky, 0.3), mixHex(top, sky, 0.25)), front = tones(fill, top);
  for (const m of [[40, 74, 40], [150, 52, 25], [248, 82, 46], [372, 60, 30], [462, 70, 38], [566, 58, 22]]) k.wrap(() => massif(g, m, BACK, back, sunDir));
  rect(g, back[1], 0, BACK, P, FRONT - BACK);
  for (const c of [[118, 52, 46, 69, 11, 7], [330, 74, 52, 64, 14, 9], [520, 28, 40, 80, 7, 4], [624, 34, 30, 76, 8, 5]]) k.wrap(() => walls(g, c, FRONT, front, sunDir));
  rect(g, fill, 0, FRONT, P, h);
}

// ── middle: cratered plain, moon base, lander, rocket ─────
const plain = (x, P) => 50 + 3 * wave(x, P, 2, 1) + 2 * wave(x, P, 5, 3) + wave(x, P, 13, 0.5);
const BASE_X = 150, DISH = 232, LANDER = 392, PAD = 612;

// Crater lying on flat ground: bright far wall, dark floor, a thin lit lip in front.
function crater(g, cx, cy, rx, [dark, fill, lit, rim], sunDir) {
  const ry = Math.max(2, Math.round(rx * 0.3)), inside = (dx, dy) => (dx / (rx + 0.5)) ** 2 + (dy / (ry + 0.5)) ** 2 <= 1;
  for (let dy = -ry - 1; dy <= ry + 1; dy++) for (let dx = -rx - 1; dx <= rx + 1; dx++) {
    let c = null;
    if (inside(dx, dy)) c = inside(dx, dy - Math.ceil(ry * 0.8)) ? (dx * sunDir > rx * 0.25 ? mixHex(dark, '#0c0818', 0.35) : dark) : dx * sunDir > rx * 0.55 ? fill : lit;
    else if (inside(dx, dy + 1)) c = rim;                             // far rim
    else if (inside(dx, dy - 1)) c = lit;
    if (c) rect(g, c, cx + dx, cy + dy);
  }
}

const HULL = ['#4c4470', '#746c98', '#a29cc0'];    // shadow, body, sunlit
function dome(g, x, y, r, sunDir) {
  for (let dy = 0; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r + r) continue;
    const light = dx * sunDir / r * 0.7 + dy / r * 0.6;
    let c = HULL[light > 0.55 + 0.2 * bayer(dx, dy) ? 2 : light > -0.15 + 0.25 * bayer(dx, dy) ? 1 : 0];
    if (mod(dx, 8) === 0 && dy > 6) c = HULL[0];
    rect(g, c, x + dx, y - dy);
  }
  for (let dx = -r + 4; dx <= r - 5; dx += 6) { rect(g, '#2c2448', x + dx - 1, y - 6, 4, 4); rect(g, '#d8c8b0', x + dx, y - 5, 2, 2); }
  rect(g, HULL[0], x - r - 1, y, 2 * r + 3, 2);
}

function paintMid(k) {
  const { g, P, h, pal, sunDir } = k, fill = hexRgb(pal.mid.fill), top = hexRgb(pal.mid.top), deep = [20, 12, 40];
  const ys = Array.from({ length: P }, (_, x) => Math.round(plain(x, P)));
  k.pixels((x, y) => {
    const dy = y - ys[x];
    if (dy < 0) return null;
    if (dy === 0) return top;
    if (dy < 6 && bayer(x, y) < 0.7 - dy * 0.11) return mixRgb(fill, top, 0.6);
    const n = noise(x, y * 3.5, 24, 61);
    let c = n > 0.66 && bayer(x, y) < 0.5 ? mixRgb(fill, top, 0.3) : n < 0.3 && bayer(x, y) < 0.5 ? mixRgb(fill, deep, 0.25) : fill;
    return hash(x * 613 + y * 7) < 0.012 ? mixRgb(c, top, 0.6) : c;
  });
  const tones = [mixHex(pal.mid.fill, '#0c0818', 0.4), pal.mid.fill, mixHex(pal.mid.fill, pal.mid.top, 0.65), mixHex(pal.mid.top, '#c8c0f0', 0.3)];
  const put = (x, draw) => k.wrap(() => draw(x, ys[mod(x, P)]));
  for (const [x, down, r] of [[24, 13, 20], [70, 7, 6], [262, 20, 30], [330, 8, 9], [352, 30, 12], [470, 14, 24], [524, 7, 7], [556, 25, 11], [686, 9, 13], [736, 27, 26], [120, 28, 14], [200, 33, 8], [420, 34, 17]])
    put(x, (px, y) => crater(g, px, y + down, r, tones, sunDir));

  k.lamps = [];
  const lamp = (x, y, color, s) => k.lamps.push({ x, y, color, s });
  // Moon base: domes joined by tubes, solar panels, a dish on a mast.
  put(BASE_X, (x, y) => {
    const by = y + 5;
    for (const [a, w] of [[-34, 20], [14, 24]]) { rect(g, HULL[1], x + a, by - 5, w, 5); rect(g, HULL[2], x + a, by - 5, w, 1); rect(g, HULL[0], x + a, by - 1, w, 1); for (let i = 3; i < w; i += 5) rect(g, HULL[0], x + a + i, by - 5, 1, 5); }
    dome(g, x, by, 17, sunDir); dome(g, x - 42, by + 1, 10, sunDir); dome(g, x + 45, by, 9, sunDir);
    rect(g, HULL[0], x, by - 24, 1, 7); lamp(x, by - 25, RED, 0);
    for (let i = 0; i < 3; i++) {                                   // tilted solar panels
      const px = x - 102 + i * 15;
      rect(g, HULL[0], px + 6, by - 4, 1, 5);
      for (let r = 0; r < 5; r++) { rect(g, r === 2 ? HULL[0] : '#2c4478', px + (4 - r >> 1), by - 9 + r, 11, 1); rect(g, '#6c90c0', px + (4 - r >> 1) + (sunDir > 0 ? 8 : 1), by - 9 + r, 2, 1); }
      rect(g, HULL[2], px + 2, by - 10, 11, 1);
    }
  });
  k.dish = { x: DISH, y: ys[DISH] - 14 };
  for (let y = -12; y < 6; y++) rect(g, HULL[0], DISH - 1 - (y > 0 ? y >> 1 : 0), ys[DISH] + y, 1, 1), rect(g, HULL[1], DISH + 1 + (y > 0 ? y >> 1 : 0), ys[DISH] + y);
  // Lander on four legs, and a flag.
  put(LANDER, (x, y) => {
    const by = y + 6;
    for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) rect(g, HULL[1], x + s * (7 + (i >> 1)), by - 9 + i); rect(g, HULL[2], x + s * 11 - 2, by, 5, 1); }
    rect(g, '#94685c', x - 8, by - 12, 17, 8); rect(g, '#6c4850', sunDir > 0 ? x - 8 : x + 3, by - 12, 6, 8); rect(g, '#b88c78', x - 8, by - 12, 17, 1); rect(g, HULL[0], x - 3, by - 4, 7, 2);
    rect(g, HULL[1], x - 6, by - 21, 13, 9); rect(g, HULL[2], sunDir > 0 ? x + 3 : x - 6, by - 21, 4, 9); rect(g, HULL[0], sunDir > 0 ? x - 6 : x + 4, by - 21, 3, 9);
    rect(g, HULL[2], x - 4, by - 23, 9, 2); rect(g, '#2c2448', x - 2, by - 19, 4, 4); rect(g, '#88b0d8', x, by - 18); rect(g, HULL[1], x + 6, by - 26, 1, 6); rect(g, HULL[2], x + 5, by - 27, 3, 1);
    const f = x + 28;                                               // flag on a pole with a top bar
    rect(g, '#c8c4dc', f, by - 20, 1, 21); rect(g, '#c8c4dc', f, by - 20, 14, 1);
    for (let i = 0; i < 13; i++) for (let r = 0; r < 9; r++) {       // a rippled Greek flag
      const canton = i < 5 && r < 5, white = canton ? i === 2 || r === 2 : r % 2;
      rect(g, white ? '#bcb4d0' : '#4860a8', f + 1 + i, by - 19 + r + (i % 6 > 2 ? 1 : 0));
    }
    for (let i = 0; i < 9; i++) rect(g, tones[0], x + 14 + i * 3, by + 3 + (i & 1));      // footprints
  });
  // Rocket on its pad with a gantry.
  put(PAD, (x, y) => {
    const by = y + 5;
    rect(g, HULL[1], x - 22, by - 3, 40, 3); rect(g, HULL[2], x - 22, by - 3, 40, 1); rect(g, HULL[0], x - 18, by, 32, 3);
    for (let r = 0; r < 34; r++) {
      const hw = r > 25 ? Math.max(0, Math.round(5 * Math.sqrt((34 - r) / 9))) : 5, yy = by - 7 - r;
      rect(g, HULL[2], x - hw, yy, 2 * hw + 1, 1); rect(g, HULL[1], sunDir > 0 ? x - hw : x + 1, yy, hw, 1);
      if (hw > 2) rect(g, HULL[0], sunDir > 0 ? x - hw : x + hw - 1, yy, 2, 1);
      if (r === 8 || r === 24 || r > 30) rect(g, '#a84c68', x - hw, yy, 2 * hw + 1, 1);
    }
    for (let r = 0; r < 9; r++) { const w = 1 + (r >> 1); rect(g, '#a84c68', x - 5 - w, by - 13 + r, w, 1); rect(g, '#7c3454', x + 6, by - 13 + r, w, 1); }
    rect(g, '#2c2448', x - 3, by - 7, 7, 3); rect(g, '#2c2448', x - 1, by - 29, 3, 3); rect(g, '#88b0d8', x, by - 29);
    for (let r = 0; r < 40; r++) { const t = by - 4 - r; rect(g, HULL[0], x - 19, t); rect(g, HULL[1], x - 13, t); rect(g, HULL[0], x - 19 + (r % 12 < 6 ? r % 12 : 12 - r % 12), t); }
    for (const a of [20, 32]) rect(g, HULL[1], x - 12, by - a, 7, 1);
    lamp(x - 16, by - 45, RED, 0.7); lamp(x + 16, by - 4, LAMP, 0.2); lamp(x - 21, by - 4, LAMP, 1.2);
  });
  for (const x of [84, 204, 300, 660]) put(x, (px, y) => { rect(g, HULL[0], px, y - 2, 1, 6); lamp(px, y - 3, LAMP, px * 0.01); });   // marker posts
}

function liveMid(ctx, k, x0, y0, t) {
  for (const l of k.lamps) {
    const x = x0 + l.x;
    if (x < -2 || x > W + 2 || (t * 0.7 + l.s) % 2 > 1.1) continue;
    ctx.globalAlpha = 0.3; rect(ctx, l.color, x - 1, y0 + l.y - 1, 3, 3); ctx.globalAlpha = 1;
    rect(ctx, l.color, x, y0 + l.y);
  }
  // Dish antenna turning: seen edge-on it gets narrow, facing away it shows its dark back.
  const cx = x0 + k.dish.x, cy = y0 + k.dish.y, c = Math.cos(t * 0.35), s = Math.sin(t * 0.35);
  if (cx < -12 || cx > W + 12) return;
  for (let dy = -7; dy <= 7; dy++) {
    const q = Math.sqrt(1 - (dy / 7.5) ** 2), hw = Math.max(1, Math.round(9 * q * Math.abs(c))), off = Math.round(-s * 3 * q * q);
    rect(ctx, c > 0 ? HULL[2] : HULL[1], cx + off - hw, cy + dy, 2 * hw + 1, 1);
    if (c <= 0) { rect(ctx, HULL[0], cx + off, cy + dy); rect(ctx, HULL[2], cx + off + hw, cy + dy); }
    if (c > 0 && hw > 2 && Math.abs(dy) < 6) { rect(ctx, HULL[1], cx + off - hw + 2, cy + dy, 2 * hw - 3, 1); rect(ctx, HULL[0], cx + off - hw + 2, cy + dy, hw - 1, 1); }
  }
  const fx = cx + Math.round(s * 7);
  rect(ctx, HULL[1], Math.min(cx, fx), cy, Math.abs(fx - cx) + 1, 1); rect(ctx, '#e8e4ff', fx, cy - 1, 1, 2);
}

// ── near: boulders, small craters, tracks and a parked rover ──
const soil = (x, P) => 24 + 2.5 * wave(x, P, 2, 2) + 1.5 * wave(x, P, 5, 0.3) + 0.7 * wave(x, P, 17, 1);

// Faceted boulder: a sharp edge from the summit divides the sunlit face from the shadow face.
function boulder(g, x, y, r, [dark, fill, lit, rim], sunDir) {
  const tall = Math.round(r * 1.1), peak = Math.round((hash(x) - 0.5) * r * 0.7);
  for (let dx = -r; dx <= r; dx++) {
    const h = Math.round(tall * Math.min(1, 1.45 * (1 - Math.abs(dx - peak) / (r + 1 + Math.abs(peak) * Math.sign((dx - peak) * peak)))) - 1.6 * noise(dx + r, 0, 4, x));
    for (let i = -2; i < h; i++) {
      const side = (dx - peak + sunDir * (h - i) * 0.0 + sunDir * (tall - i) * 0.35 - sunDir * 2) * sunDir;
      rect(g, i === h - 1 ? (side > 0 ? rim : lit) : side > 0 ? lit : i < 2 || dx * sunDir < -r * 0.5 ? dark : fill, x + dx, y - i);
    }
  }
}

function paintNear(k) {
  const { g, P, pal, sunDir } = k, fill = hexRgb(pal.near.fill), top = hexRgb(pal.near.top), deep = [12, 7, 24];
  const ys = Array.from({ length: P }, (_, x) => Math.round(soil(x, P)));
  k.pixels((x, y) => {
    const dy = y - ys[x];
    if (dy < 0) return null;
    let c = dy < 1 || (dy < 5 && bayer(x, y) < 0.55 - dy * 0.1) ? top : fill;
    const n = noise(x, y * 2, 9, 87);
    if (dy > 5 && n > 0.72 && bayer(x, y) < 0.5) c = mixRgb(fill, top, 0.3); else if (dy > 5 && n < 0.25) c = mixRgb(fill, deep, 0.2);
    const depth = clamp01((dy - 24) / 80) * 3, step = Math.floor(depth) + (depth % 1 > bayer(x, y) ? 1 : 0);   // pits get darker downwards
    return step ? mixRgb(c, deep, step * 0.24) : c;
  });
  const tones = [mixHex(pal.near.fill, '#0c0818', 0.45), pal.near.fill, mixHex(pal.near.top, '#9080c0', 0.15), mixHex(pal.near.top, '#c0b0f0', 0.4)];
  const put = (x, draw) => k.wrap(() => draw(x, ys[mod(x, P)]));
  for (const [x, d, r] of [[92, 9, 13], [262, 15, 20], [446, 8, 9], [560, 17, 15]]) put(x, (px, y) => crater(g, px, y + d, r, tones, sunDir));
  for (const [x, r] of [[30, 13], [47, 6], [176, 9], [330, 5], [372, 15], [391, 7], [512, 6], [604, 10]]) put(x, (px, y) => boulder(g, px, y + 2, r, tones, sunDir));
  for (let x = 112; x < 232; x++) for (const d of [5, 10]) if (x % 4 < 2) rect(g, tones[x % 4 ? 2 : 0], x, ys[x] + d, 1, 2);   // wheel tracks
  put(234, (x, y) => {                                              // small rover
    const by = y + 6, body = '#6c6494', sh = '#48406c', hi = '#9c94bc';
    for (const wx of [-11, 0, 11]) { rect(g, '#140e26', x + wx - 3, by - 6, 7, 6); rect(g, '#140e26', x + wx - 2, by - 7, 5, 8); rect(g, sh, x + wx - 1, by - 4, 3, 3); rect(g, hi, x + wx, by - 3); }
    rect(g, sh, x - 14, by - 10, 29, 3); rect(g, body, x - 13, by - 14, 27, 4); rect(g, hi, x - 13, by - 14, 27, 1);
    rect(g, '#2c4478', x - 13, by - 18, 14, 3); rect(g, '#6c90c0', x - 13, by - 18, 14, 1); rect(g, sh, x - 7, by - 15, 2, 1);
    rect(g, body, x + 7, by - 23, 2, 9); rect(g, hi, x + 4, by - 26, 8, 4); rect(g, '#140e26', x + 9, by - 25, 2, 2); rect(g, sh, x - 12, by - 25, 1, 7); rect(g, hi, x - 13, by - 26, 3, 1);
  });
  for (const [x, n] of [[292, 2], [470, 1]]) put(x, (px, y) => {    // crates
    for (let i = 0; i <= n; i++) {
      const cx = px + (i === 2 ? 6 : i * 13), by = y + 4 - (i === 2 ? 10 : 0);
      rect(g, '#5c5488', cx, by - 10, 12, 10); rect(g, '#8880ac', cx, by - 10, 12, 1); rect(g, '#40386c', sunDir > 0 ? cx : cx + 9, by - 9, 3, 9);
      rect(g, '#40386c', cx + 2, by - 7, 8, 1); rect(g, '#40386c', cx + 2, by - 3, 8, 1); rect(g, '#a06078', cx + 5, by - 6, 2, 2);
    }
  });
  for (const x of [144, 532]) put(x, (px, y) => {                   // lamp mast
    glow(g, px + 4, y - 23, 12, LAMP, 0.1);
    rect(g, '#48406c', px, y - 26, 1, 29); rect(g, '#8880ac', px + 1, y - 26, 1, 29); rect(g, '#48406c', px - 2, y + 2, 6, 2);
    rect(g, '#8880ac', px, y - 27, 7, 1); rect(g, '#e0f8ff', px + 3, y - 26, 3, 2);
  });
  for (let i = 0; i < 70; i++) {                                    // pebbles
    const x = Math.floor(hash(i + 300) * P), y = ys[x] + 3 + Math.floor(hash(i + 370) * 20);
    rect(g, tones[2], x, y, 2, 1); rect(g, tones[0], x, y + 1, 2, 1);
  }
}

// ── sky life: a satellite, and now and then a saucer far away ──
function sky(ctx, t) {
  const lap = Math.floor(t / 34), p = t - lap * 34, x = Math.round(p * 16 - 20), y = Math.round(16 + hash(lap + 3) * 36 + p * 0.5);
  if (x > -8 && x < W + 8) {
    rect(ctx, '#b0a8d0', x - 1, y - 1, 3, 3); rect(ctx, '#e8e4ff', x, y - 1); rect(ctx, '#7c749c', x - 3, y, 7, 1);
    for (const s of [-7, 4]) { rect(ctx, '#4868a8', x + s, y - 1, 4, 3); rect(ctx, '#88a8d8', x + s, y - 1, 4, 1); }
    if (t % 1.6 < 0.3) rect(ctx, RED, x, y + 2);
  }
  const n = Math.floor((t + 40) / 57), q = (t + 40) - n * 57;       // a tiny saucer hopping across
  if (q > 9) return;
  const ux = Math.round(W - 40 - q * 24 - hash(n) * 60), uy = Math.round(24 + hash(n + 9) * 30 + 5 * Math.sin(q * 2.3));
  rect(ctx, '#88e0c8', ux - 1, uy - 2, 3, 2); rect(ctx, '#a8a0c8', ux - 4, uy, 9, 1); rect(ctx, '#6c649c', ux - 2, uy + 1, 5, 1);
  rect(ctx, t % 0.5 < 0.25 ? '#ff80c0' : '#80ffd0', ux - 3 + 3 * (Math.floor(t * 6) % 3), uy);
}

// ── foreground silhouettes: boulders, a crater lip, an antenna ──
const DARK = '#0e0a1c', DARK2 = '#1e1736', EDGE = '#322854';
const fore = [
  { w: 46, h: 20, paint(g) { const t = [DARK, DARK, DARK2, EDGE]; boulder(g, 16, 17, 15, t, 1); boulder(g, 35, 18, 9, t, 1); } },
  { w: 60, h: 14, paint(g) {                                        // the lip of a crater
    for (let x = 0; x < 60; x++) {
      const u = (x - 30) / 30, h = Math.round(13 * (1 - u * u) - 6 * Math.max(0, 1 - (u * 2.2) ** 2) + 2 * noise(x, 0, 5, 41));
      if (h > 0) { rect(g, DARK, x, 14 - h, 1, h); rect(g, x > 30 ? EDGE : DARK2, x, 14 - h, 1, 1); }
    }
  } },
  { w: 24, h: 24, paint(g) {                                        // a small dish aerial, tilted
    rect(g, DARK, 11, 13, 3, 9); rect(g, DARK, 7, 21, 11, 3); rect(g, DARK2, 13, 14, 1, 7);
    for (let y = 0; y < 18; y++) for (let x = 0; x < 24; x++) {
      const u = (x - 11 + y - 9) * 0.707, v = (y - 9 - x + 11) * 0.707;   // axes turned by 45°
      if (v >= 0 && (u / 9) ** 2 + (v / 6) ** 2 <= 1) rect(g, v < 1 ? EDGE : DARK, x, y);
    }
    for (let i = 0; i < 7; i++) rect(g, DARK, 11 + i, 9 - i);
    rect(g, EDGE, 17, 2, 2, 2);
  } },
];

// ── things buried in the regolith and the rock ────────────
// Cluster of pointed crystals standing on y = h.
function crystals(g, spikes, h, [dark, mid, light]) {
  for (const [x, tall, lean] of spikes) for (let i = 0; i < tall; i++) {
    const hw = Math.min(2, (tall - 1 - i) >> 1), px = Math.round(x + lean * i);
    rect(g, mid, px - hw, h - 1 - i, 2 * hw + 1, 1); rect(g, dark, px - hw, h - 1 - i); if (hw) rect(g, light, px + hw, h - 1 - i);
  }
}
const gems = tones => ({ w: 20, h: 13, paint(g) { crystals(g, [[5, 9, -0.3], [9, 13, 0], [13, 8, 0.4], [16, 5, 0.3]], 13, tones); rect(g, tones[0], 2, 12, 17, 1); } });
const probe = { w: 26, h: 16, paint(g) {                            // part of an old probe
  rect(g, '#5c5870', 3, 6, 11, 8); rect(g, '#a8a4b8', 3, 6, 11, 1); rect(g, '#706c84', 5, 8, 4, 3);
  for (let i = 0; i < 8; i++) rect(g, '#5c5870', 14 + i, 9 - (i >> 1), 1, 2);
  rect(g, '#56688c', 19, 1, 6, 6); rect(g, '#7c8cac', 19, 3, 6, 1); rect(g, '#7c8cac', 21, 1, 1, 6); rect(g, '#5c5870', 1, 13, 4, 2);
} };
const hollow = { w: 34, h: 14, paint(g) {                           // lava-tube hollow
  for (let x = 0; x < 34; x++) {
    const v = Math.sqrt(Math.max(0, 1 - ((x - 16.5) / 17) ** 2)), t = Math.round(7 - 6 * v + noise(x, 0, 4, 5)), b = Math.round(7 + 5 * v);
    rect(g, '#4a4458', x, t, 1, b - t); rect(g, '#5e586e', x, b - 2, 1, 2); rect(g, '#aaa4ba', x, b, 1, 1);
    if (x % 7 === 3 && v > 0.6) rect(g, '#6c667c', x, t, 1, 3);
  }
} };
const fossil = { w: 24, h: 13, paint(g) {                           // something that once lived here
  const a = '#c0bcc8', d = '#56506a';
  blob(g, [[6, 6, 4.5]], ['#8c889c', a, '#d0ccd8'], -1); rect(g, d, 4, 5, 2, 2); rect(g, d, 8, 5, 2, 2); rect(g, d, 6, 9, 3, 1);
  for (let i = 0; i < 6; i++) { const x = 11 + i * 2, y = 6 + Math.round(2 * Math.sin(i * 0.9)); rect(g, a, x, y, 2, 1); rect(g, d, x, y - 2 + (i > 3), 1, 2); rect(g, d, x, y + 1, 1, 2 - (i > 3)); }
} };
const ice = { w: 30, h: 11, paint(g) {                              // layered ice
  for (let x = 0; x < 30; x++) {
    const cut = Math.round(3 * Math.max(0, Math.abs(x - 14.5) - 9) / 6), w = Math.round(Math.sin(x * 0.3));
    for (const [r, c] of [[1, '#b0c4dc'], [3, '#8c9cbc'], [5, '#a4b8d4'], [7, '#78809c']]) if (r >= cut && r < 9 - cut) rect(g, c, x, r + w + 1, 1, 2);
  }
} };
const stones = { w: 17, h: 9, paint(g) { blob(g, [[4, 5, 3.4], [12, 5, 4]], ['#5a546c', '#746e86', '#9c96ac'], -1); } };
const buried = {
  regolith: [gems(['#5c6090', '#8c98c4', '#c4d4f0']), ice, probe, fossil, hollow, stones],
  rock: [gems(['#585478', '#8480a8', '#b4b0d4']), ice, hollow, stones],
};

export const moon = {
  layers: [
    { period: 640, top: 20, factor: 0.08, paint: paintFar },
    { period: 768, top: 62, factor: 0.22, head: 8, paint: paintMid, live: liveMid },
    { period: 640, top: 105, factor: 0.5, head: 8, paint: paintNear },
  ],
  clouds: { kind: 'puffy', count: 0 },
  sky, fore, buried,
};
