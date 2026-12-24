// 5×7 bitmap font: digits, Greek capitals, the Latin capitals that differ, a few signs.
// Text is drawn in capitals without accents, as is usual in Greek.

import { makeCanvas } from './sprites.js';

// One character per row, a base-32 digit whose five bits are the pixels: v = 11111, h = 10001, 4 = 00100.
const GLYPHS = {
  0: 'ehjlphe', 1: '4c4444e', 2: 'eh1688v', 3: 'u11e11u', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c',
  Α: 'ehhvhhh', Β: 'uhhuhhu', Γ: 'vgggggg', Δ: '44aahhv', Ε: 'vgguggv', Ζ: 'v1248gv', Η: 'hhhvhhh', Θ: 'ehhvhhe', Ι: 'e44444e', Κ: 'hikokih',
  Λ: '44aahhh', Μ: 'hrllhhh', Ν: 'hpljhhh', Ξ: 'v00e00v', Ο: 'ehhhhhe', Π: 'vhhhhhh', Ρ: 'uhhuggg', Σ: 'vg848gv', Τ: 'v444444', Υ: 'hha4444',
  Φ: '4elle44', Χ: 'hha4ahh', Ψ: 'llle444', Ω: 'ehhhaar',
  C: 'ehggghe', D: 'uhhhhhu', F: 'vggcggg', G: 'ehgnhhe', J: '72222ic', L: 'ggggggv', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllra',
  ':': '0cc0cc0', '.': '00000cc', ',': '0000448', '+': '044v440', '-': '000v000', '–': '000v000', '/': '11248gg', '!': '4444404', ';': '0400448',
  '×': '0ha4ah0', '(': '2488842', ')': '8422248', '%': 'op248j3', '·': '0004000', "'": '4400000',
  '●': '0evvve0', '▮': 'vvvvvvv', '▯': 'vhhhhhv',
};
const SAME = { A: 'Α', B: 'Β', E: 'Ε', Z: 'Ζ', H: 'Η', I: 'Ι', K: 'Κ', M: 'Μ', N: 'Ν', O: 'Ο', T: 'Τ', Y: 'Υ', X: 'Χ' };

export const LINE = 7;   // height of a line (px)

// Characters the font can draw for a text: capitals, no accents.
export const plain = text => [...String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()].map(c => SAME[c] ?? c);

// Pixel rows of a character, cut to its own width (digits keep all five columns, so counters do not jump).
const shapes = new Map();
function shape(c) {
  let s = shapes.get(c);
  if (s) return s;
  const rows = [...(GLYPHS[c] ?? '0000000')].map(d => parseInt(d, 32)), used = rows.reduce((a, b) => a | b, 0);
  let left = 0, right = 4;
  if (!/\d/.test(c) && used) { while (!(used >> (4 - left) & 1)) left++; while (!(used >> (4 - right) & 1)) right--; }
  if (!used) right = 2;   // space
  s = { rows, left, w: right - left + 1 };
  shapes.set(c, s);
  return s;
}

export const textWidth = text => plain(text).reduce((w, c) => w + shape(c).w + 1, -1);
export const knows = c => c === ' ' || c in GLYPHS;

// Each glyph once per colour, with a dark rim all round so it reads on any background.
const cache = new Map();
function glyph(c, color) {
  const key = c + color;
  let cv = cache.get(key);
  if (cv) return cv;
  const { rows, left, w } = shape(c), g = (cv = makeCanvas(w + 2, LINE + 3)).getContext('2d');
  const each = f => rows.forEach((bits, y) => { for (let x = 0; x < w; x++) if (bits >> (4 - left - x) & 1) f(x + 1, y + 1); });
  g.fillStyle = '#1a1423'; each((x, y) => g.fillRect(x - 1, y - 1, 3, 4));
  g.fillStyle = color; each((x, y) => g.fillRect(x, y, 1, 1));
  cache.set(key, cv);
  return cv;
}

// align: 0 = x is the left edge, 0.5 = the middle, 1 = the right edge. Returns the width drawn.
export function drawLabel(ctx, text, x, y, { color = '#ffffff', scale = 1, align = 0 } = {}) {
  const width = textWidth(text) * scale;
  let cx = Math.round(x - width * align);
  for (const c of plain(text)) {
    const img = glyph(c, color);
    ctx.drawImage(img, cx - scale, y - scale, img.width * scale, img.height * scale);
    cx += (img.width - 1) * scale;
  }
  return width;
}
