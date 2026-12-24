import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCREENS } from '../src/ui/menus.js';
import { defaultSave } from '../src/core/save.js';

const save = defaultSave();
const results = stars => SCREENS.results.html({ save }, {
  r: { stars, time: 50, targetTime: 60, collected: 1, total: 20, bonus: 0 }, rec: { earned: 5 }, hasNext: true, total: 5, nextId: '1-2',
});

test('results panel: a gold star for each one earned, grey for the rest', () => {
  for (const n of [1, 2, 3]) {
    const row = results(n).match(/<div id="stars">.*?<\/div>/s)[0];
    assert.equal(row.split('★').length - 1, n);
    assert.equal(row.split('☆').length - 1, 3 - n);
  }
});

test('lost panel: R restarts, C and the flag button only with a flag', () => {
  assert.equal(SCREENS.lost.keys.KeyR, 'again');
  assert.doesNotMatch(SCREENS.lost.html({ save }, { checkpoint: null }), /data-act="checkpoint"/);
  assert.match(SCREENS.lost.html({ save }, { checkpoint: { startX: 5 } }), /data-act="checkpoint"/);
});
