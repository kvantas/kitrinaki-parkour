import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { knows, plain, textWidth } from '../src/render/font.js';

test('font: Greek is drawn in capitals without accents', () => {
  assert.equal(plain('Ανάποδη τούμπα ×2').join(''), 'ΑΝΑΠΟΔΗ ΤΟΥΜΠΑ ×2');
  assert.equal(plain('Φάντασμα').join(''), 'ΦΑΝΤΑΣΜΑ');
});

test('font: digits are equally wide, so counters do not jump', () => {
  for (const d of '0123456789') assert.equal(textWidth(d), 5);
});

test('font: it has every character the game shows with it', () => {
  // String literals of the files whose texts end up in the in-game display.
  const files = ['src/game/tricks.js', 'src/minigames/coinrush.js', 'src/minigames/daily.js', 'src/minigames/ghost.js', 'src/minigames/longjump.js', 'src/minigames/stunt.js'];
  for (const f of files) {
    const greek = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\/\/.*$/gm, '').match(/[\u0370-\u03ff\u1f00-\u1fff●▮▯×·]+/gu) ?? [];
    for (const c of plain(greek.join(''))) assert.ok(knows(c), `${f}: ${c}`);
  }
  for (const c of plain('0:12.3 km/h +5 (7) ! / – % ,.')) assert.ok(knows(c), c);
});
