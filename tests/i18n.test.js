// English: every text the player can see has a translation, and no Greek is left on an English screen.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { t, setLanguage, language, otherLanguage } from '../src/core/i18n.js';
import { EN } from '../src/core/en.js';
import { defaultSave, normalize } from '../src/core/save.js';
import { knows, plain } from '../src/render/font.js';
import { SCREENS } from '../src/ui/menus.js';
import { CAR_LIST } from '../src/cars/specs.js';
import { UPGRADES, STAT_NAMES } from '../src/cars/upgrades.js';
import { LEVEL_LIST } from '../src/levels/index.js';
import { ACHIEVEMENTS } from '../src/game/achievements.js';
import { WORLDS } from '../src/game/progress.js';
import { HINTS } from '../src/game/tutorial.js';
import { MINIGAMES } from '../src/minigames/index.js';
import { applyCheat } from '../src/game/codes.js';
import { gateTip, gateAdvice, contraptionTip, landingAdvice } from '../src/game/needs.js';
import { Run } from '../src/game/run.js';

const GREEK = /[\u0370-\u03ff\u1f00-\u1fff]/;
afterEach(() => setLanguage('el'));

test('t: Greek by default, English on request, values filled in, unknown texts stay', () => {
  assert.equal(t('Πίσω'), 'Πίσω');
  assert.equal(t`Χρόνος ${'0:10'} (στόχος ${'0:20'})`, 'Χρόνος 0:10 (στόχος 0:20)');
  setLanguage('en');
  assert.equal(language(), 'en');
  assert.equal(otherLanguage(), 'el');
  assert.equal(t('Πίσω'), 'Back');
  assert.equal(t`Χρόνος ${'0:10'} (στόχος ${'0:20'})`, 'Time 0:10 (target 0:20)');
  assert.equal(t('άγνωστο'), 'άγνωστο');
  setLanguage('xx');
  assert.equal(language(), 'el');
});

test('every t() text and every name in the data has an English one with the same values', () => {
  const keys = new Set();
  for (const dir of ['', 'core/', 'game/', 'ui/', 'minigames/']) for (const f of readdirSync(new URL(`../src/${dir}`, import.meta.url)).filter(n => n.endsWith('.js') && n !== 'en.js' && n !== 'i18n.js')) {
    const code = readFileSync(new URL(`../src/${dir}${f}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    for (const m of code.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) if (GREEK.test(m[1])) keys.add(m[1]);   // every Greek string literal
    // ... and every t`…${value}…`, its values numbered
    for (const m of code.matchAll(/\bt`((?:[^`$]|\$\{(?:[^{}`]|\{[^{}]*\}|`(?:[^`$]|\$\{[^{}]*\})*`)*\})*)`/g)) {
      let i = 0;
      const key = m[1].replace(/\$\{(?:[^{}`]|\{[^{}]*\}|`(?:[^`$]|\$\{[^{}]*\})*`)*\}/g, () => `{${i++}}`);
      if (GREEK.test(key)) keys.add(key);
    }
  }
  for (const c of CAR_LIST) { keys.add(c.name); keys.add(c.desc); if (c.secret) keys.add(c.secret.hint); }
  for (const u of UPGRADES) { keys.add(u.name); keys.add(u.desc); }
  for (const x of [...LEVEL_LIST, ...WORLDS, ...MINIGAMES]) keys.add(x.name);
  for (const x of Object.values(STAT_NAMES)) keys.add(x);
  for (const x of Object.values(HINTS).flat()) keys.add(x);
  for (const x of ACHIEVEMENTS) { keys.add(x.name); keys.add(x.desc); }
  assert.ok(keys.size > 250, `only ${keys.size} texts found`);
  const missing = [...keys].filter(k => !(k in EN));
  assert.deepEqual(missing, []);
  const holes = s => (s.match(/\{\d\}/g) ?? []).sort().join();
  for (const [el, en] of Object.entries(EN)) {
    assert.equal(holes(en), holes(el), el);
    assert.ok(!GREEK.test(en), `Greek letters in: ${en}`);
  }
});

test('no Greek on any English screen', () => {
  setLanguage('en');
  const fresh = defaultSave(), rich = defaultSave();
  applyCheat(rich);
  rich.coins = 5000;
  for (const l of LEVEL_LIST) rich.levels[l.id] = { stars: 2, bestTime: 50, bestCoins: 3 };
  rich.minigames.ghosts['1-1'] = { time: 30, car: 'mini', up: {}, inputs: [] };
  rich.minigames.longjump.best = 40; rich.minigames.stunt.best = 900; rich.minigames.coinrush.bestCoins = 9;
  const r = { time: 40, targetTime: 50, collected: 3, total: 9, bonus: 4, stars: 2 }, res = { title: t('Σχεδόν!'), lines: [t`Πόντοι ${5}`], earned: 3, record: true };
  const data = {
    login: [{ day: 3, reward: 30, rewards: [20, 25, 30, 40] }], results: [{ r, rec: { earned: 7, newBestTime: true }, hasNext: true, total: 90, nextId: '1-2' }], miniresults: [{ res, total: 5 }],
    lost: [{ hasFlag: true, advice: landingAdvice('landing') }, { hasFlag: false }], paused: [{ mini: true }, { hasFlag: true }, {}], codes: [{ code: '12' }], settings: [{}],
    levels: WORLDS.map(w => ({ world: w.id })), garage: CAR_LIST.map((_, car) => ({ car })),
  };
  for (const [name, screen] of Object.entries(SCREENS)) for (const save of [fresh, rich]) for (const d of data[name] ?? [{}]) {
    const html = screen.html({ save, confirm: false }, d) + screen.html({ save, confirm: true }, d);
    const left = html.replaceAll('Ελληνικά', '').match(/[^<>"]*[\u0370-\u03ff\u1f00-\u1fff][^<>"]*/);   // the button to go back to Greek
    assert.equal(left, null, `${name}: ${left?.[0]}`);
  }
});

test('no Greek in the English hints and mini-games, and the pixel font can write them', () => {
  setLanguage('en');
  const texts = [], save = defaultSave();
  for (const l of LEVEL_LIST) for (const o of l.objects ?? []) {
    const run = { car: { chassis: { x: (o.button ?? o.x) - 5 } }, objects: [{ def: o }] };
    texts.push(contraptionTip(run), gateTip(run, save, 'kitrinaki'), gateTip(run, save, 'mini'));
    if (o.type === 'gate') texts.push(gateAdvice(o, save, 'kitrinaki').text, gateAdvice(o, save, 'mini').text);
  }
  const shown = [];
  for (const m of MINIGAMES) {
    if (m.id === 'ghost') save.minigames.ghosts['1-1'] = { time: 30, car: 'mini', up: {}, inputs: [] };
    const game = m.create(save, '1-1');
    for (let i = 0; i < 300; i++) game.step(true, false);
    const res = game.finish(save);
    shown.push(game.hud.info, game.hud.big);
    texts.push(m.best(save), res.title, ...res.lines);
  }
  for (const s of [...texts, ...shown]) assert.ok(!GREEK.test(s ?? ''), s);
  for (const s of shown) for (const c of plain(s ?? '')) assert.ok(knows(c), `${c} in ${s}`);
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') assert.ok(knows(plain(c)[0]), c);
  assert.ok(new Run(LEVEL_LIST[0], CAR_LIST[0]).car);
});

test('a new game starts in English; a language in the save is kept', () => {
  assert.equal(defaultSave().settings.lang, 'en');
  assert.equal(normalize({ settings: { lang: 'en' } }).settings.lang, 'en');
  assert.equal(normalize({ settings: { lang: 'el' } }).settings.lang, 'el');
  assert.equal(normalize({ settings: { muted: true } }).settings.lang, 'en');
  assert.equal(normalize({ settings: { lang: 'fr' } }).settings.lang, 'en');
});
