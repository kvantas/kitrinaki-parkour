// Level codes (sequential unlock) and the upgrade-gate rules and hints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSave } from '../src/core/save.js';
import { levelCode, codeLevel, enterCode, CHEAT_CODE, LEVELS_CODE } from '../src/game/codes.js';
import { isUnlocked, worldOpen } from '../src/game/progress.js';
import { LEVEL_LIST, LEVELS } from '../src/levels/index.js';
import { levelNeeds, missingNeeds, blockingNeed, gateTip, gateAdvice, contraptionTip } from '../src/game/needs.js';
import { nextGoal } from '../src/game/meta.js';
import { Run } from '../src/game/run.js';
import { CARS } from '../src/cars/specs.js';

test('codes: one 4-digit code per level, all different, stable', () => {
  const codes = LEVEL_LIST.map(l => levelCode(l.id));
  assert.equal(new Set(codes).size, codes.length);
  for (const c of codes) assert.match(c, /^[1-9]\d{3}$/);
  for (const l of LEVEL_LIST) assert.equal(codeLevel(levelCode(l.id)), l.id);
  assert.equal(levelCode('1-2'), levelCode('1-2'));
  // neighbouring levels do not give evenly spaced codes
  const d = LEVEL_LIST.slice(0, 4).map(l => Number(levelCode(l.id)));
  assert.ok(d[1] - d[0] !== d[2] - d[1] || d[2] - d[1] !== d[3] - d[2]);
});

test('codes: a code opens its level and every level before it, never later ones', () => {
  const s = defaultSave(), id = '3-4', code = levelCode(id);
  assert.ok(!isUnlocked(s, id));
  const res = enterCode(s, code);
  assert.deepEqual(res, { ok: true, levelId: id, opened: LEVEL_LIST.findIndex(l => l.id === id) + 1 });
  const i = LEVEL_LIST.findIndex(l => l.id === id);
  LEVEL_LIST.forEach((l, j) => assert.equal(isUnlocked(s, l.id), j <= i, l.id));
  assert.ok(worldOpen(s, 3) && !worldOpen(s, 4));
  // an earlier code does not take anything away; a wrong code does nothing
  assert.equal(enterCode(s, levelCode('1-5')).opened, 0);
  assert.equal(s.codeUnlock, id);
  assert.deepEqual(enterCode(s, '0000'), { ok: false });
  assert.equal(s.codeUnlock, id);
});

const gated = { id: 'g', start: { x: 0, y: 0 }, pieces: [{ type: 'flat', len: 300 }], objects: [{ type: 'gate', x: 100, need: 'engine', level: 2, len: 100 }, { type: 'gate', x: 200, need: 'engine', level: 1, len: 50 }], coins: [] };

test('needs: a level needs the highest gate level; the Κιτρινάκι upgrades count', () => {
  assert.deepEqual(levelNeeds(gated), { engine: 2 });
  assert.deepEqual(levelNeeds({ objects: [] }), {});
  const s = defaultSave();
  assert.deepEqual(missingNeeds(s, gated), [{ stat: 'engine', level: 2, have: 0 }]);
  s.upgrades['kitrinaki.engine'] = 2;
  assert.deepEqual(missingNeeds(s, gated), []);
  s.upgrades = { 'tzip.engine': 5 };                  // other cars' upgrades do not count
  assert.equal(missingNeeds(s, gated).length, 1);
});

test('needs: the next goal is the upgrade the next level needs', () => {
  const s = defaultSave();
  const b = blockingNeed(s, [{ ...gated, id: '1-1' }]);
  assert.deepEqual(b, { levelId: '1-1', stat: 'engine', need: 2, have: 0 });
  s.levels['1-1'] = { stars: 1 };
  assert.equal(blockingNeed(s, [{ ...gated, id: '1-1' }]), null);
  // with the real levels: whatever the first gated level is, nextGoal names its upgrade once it is next
  const first = LEVEL_LIST.find(l => levelNeeds(l).engine);
  if (first) {
    const t = defaultSave();
    for (const l of LEVEL_LIST) { if (l === first) break; t.levels[l.id] = { stars: 1, bestTime: 1, bestCoins: 0 }; }
    const g = nextGoal(t);
    assert.equal(g.stat, 'engine');
    assert.equal(g.car, 'kitrinaki');
    assert.equal(g.levelId, first.id);
    assert.match(g.label, /Μηχανή 1 \(Κιτρινάκι\)/);
  }
});

test('needs: hint near a gate sign and advice after failing it', () => {
  const s = defaultSave();
  const run = new Run(gated, CARS.kitrinaki, { startX: 80 });
  assert.match(gateTip(run, s, 'kitrinaki'), /θέλει Μηχανή 2 — έχεις 0/);
  assert.match(gateTip(run, s, 'tzip'), /γρήγορο αμάξι/);
  assert.equal(gateTip(new Run(gated, CARS.kitrinaki, { startX: 20 }), s, 'kitrinaki'), '');
  const fail = { need: 'engine', level: 2 };
  assert.deepEqual(gateAdvice(fail, s, 'kitrinaki'), { text: 'Δεν έφτασες! Θέλει Μηχανή 2 (έχεις 0). Αναβάθμισε στο γκαράζ.', garage: true });
  s.upgrades['kitrinaki.engine'] = 3;
  assert.match(gateTip(run, s, 'kitrinaki'), /✔/);
  assert.equal(gateAdvice(fail, s, 'kitrinaki').garage, false);
  assert.equal(gateAdvice(null, s, 'kitrinaki'), null);
});

test('needs: test gate levels report what they need', () => {
  assert.deepEqual(levelNeeds(LEVELS['t-gate']), { engine: 2 });
  assert.deepEqual(levelNeeds(LEVELS['t-gate-moon']), { engine: 3 });
});

test('needs: a hint before a launch button, a drawbridge button and an elevator', () => {
  const at = (id, x) => contraptionTip(new Run(LEVELS[id], CARS.kitrinaki, { startX: x }));
  assert.match(at('t-piston', 30), /Κόκκινο κουμπί/);
  assert.equal(at('t-piston', 8), '');
  assert.match(at('t-drawbridge', 20), /διακόπτη/);
  assert.match(at('t-elevator', 30), /Ασανσέρ/);
});

test('cheat code: every level open, every car owned and fully upgraded, never a level code', async () => {
  const { carUnlocked, upgradeLevel } = await import('../src/game/shop.js');
  const { UPGRADES, MAX_LEVEL } = await import('../src/cars/upgrades.js');
  assert.equal(codeLevel(CHEAT_CODE), null);
  const save = defaultSave();
  assert.deepEqual(enterCode(save, CHEAT_CODE), { ok: true, cheat: 'all' });
  assert.ok(LEVEL_LIST.every(l => isUnlocked(save, l.id)));
  for (const car of Object.values(CARS)) {
    assert.ok(save.cars.owned.includes(car.id) && carUnlocked(save, car.id), car.id);
    for (const u of UPGRADES) assert.equal(upgradeLevel(save, car.id, u.id), MAX_LEVEL);
  }
  assert.equal(save.coins, 0);
});

test('code 0666: every level open, the cars, upgrades, coins and stars stay as they are', () => {
  const s = defaultSave();
  s.coins = 70;
  s.upgrades['kitrinaki.engine'] = 2;
  const before = JSON.parse(JSON.stringify(s));
  assert.equal(LEVELS_CODE, '0666');
  assert.deepEqual(enterCode(s, '0666'), { ok: true, cheat: 'levels' });
  for (const l of LEVEL_LIST) assert.ok(isUnlocked(s, l.id), l.id);
  assert.deepEqual({ ...s, codeUnlock: null }, before);
});
