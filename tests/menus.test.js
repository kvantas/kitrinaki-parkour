import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Menus, SCREENS } from '../src/ui/menus.js';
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

test('lost panel: goes on from the flag first, from the start on request, and R and C work without a flag', () => {
  const buttons = data => [...SCREENS.lost.html({ save }, data).matchAll(/data-act="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(buttons({ hasFlag: true }), ['checkpoint', 'again', 'levels']);   // the first one is what Enter presses
  assert.deepEqual(buttons({ hasFlag: false }), ['again', 'levels']);
  for (const hasFlag of [true, false]) for (const code of ['KeyR', 'KeyC']) {
    const done = [], html = SCREENS.lost.html({ save }, { hasFlag });
    const root = { querySelector: q => (html.includes(q.slice(1, -1)) ? {} : null) };
    Menus.prototype.key.call({ name: 'lost', root, onAction: act => done.push(act) }, code);
    assert.deepEqual(done, ['checkpoint'], `${code}, flag ${hasFlag}`);   // main.js fromFlag: from the start if there is no flag
  }
});
