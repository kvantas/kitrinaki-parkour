// DOM menus drawn over the canvas. Pure view: buttons carry data-act / data-arg and are
// reported through onAction(act, arg). Works with mouse, touch and keyboard (a visible
// focus highlight moves with the arrow keys; Enter/Space select, Esc goes back).

import { t, language, otherLanguage, LANGUAGES } from '../core/i18n.js';
import { PALETTES } from '../render/palettes.js';
import { withIcons } from '../render/icons.js';
import { drawThumb } from '../render/thumbs.js';
import * as garage from './garage.js';
import * as wheel from './wheel.js';
import { nextFocus } from './focus.js';
import * as fullscreen from './fullscreen.js';
import { panelZoom } from './layout.js';
import { WORLDS, WORLD_POWER, worldLevels, worldStars, worldOpen, isUnlocked, powerBlock } from '../game/progress.js';
import { bestCar } from '../game/shop.js';
import { spinsLeft } from '../game/wheel.js';
import { MEDALS, MEDAL_ICONS, medalOf, nextMedal } from '../minigames/medals.js';
import { dateSeed } from '../minigames/daily.js';
import { LEVEL_LIST } from '../levels/index.js';
import { MINIGAMES } from '../minigames/index.js';
import { ACHIEVEMENTS } from '../game/achievements.js';
import { nextGoal, goalText, nextCar, carText, isDone } from '../game/meta.js';
import { levelCode } from '../game/codes.js';
import { missingNeeds, levelNeeds, needText, GATE_CAR } from '../game/needs.js';
import { CARS } from '../cars/specs.js';

export const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const goalLine = (save, withCar = false) => {
  const g = nextGoal(save), car = withCar && g?.stat ? nextCar(save) : null;
  return (g ? `<p class="tip${g.short ? ' far' : ''}">${goalText(g)}</p>` : '') + (car ? `<p class="tip far">${carText(car)}</p>` : '');
};
const pct = v => `${Math.round(v * 100)}%`;

const btn = (act, label, { arg = '', disabled = false, cls = '', hint = '' } = {}) =>
  `<button type="button" class="${cls}" data-act="${act}" data-arg="${arg}" data-hint="${hint}"${hint ? ` aria-label="${hint}"` : ''}${disabled ? ' disabled' : ''}>${label}</button>`;

const medals = n => MEDAL_ICONS.slice(0, n).join('');
// «The next world wants a stronger car», when that is all that keeps it closed.
const powerLine = save => {
  const b = powerBlock(save);
  return b ? `<p class="tip far">${t`${t(WORLDS[b.world - 1].name)}: θέλει αμάξι με ⚡${b.need} — έχεις ⚡${b.have}. Αναβάθμισε ή αγόρασε καλύτερο!`}</p>` : '';
};

const thumb = world => `<canvas class="thumb" data-world="${world}" width="128" height="56"></canvas>`;

const VOLUMES = [['master', 'Ήχος γενικά'], ['music', 'Μουσική'], ['sfx', 'Εφέ']];
const ARROWS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
const WALLET = new Set(['title', 'worlds', 'levels', 'settings', 'minis', 'ghosts', 'wheel']);
const DIGIT_KEYS = Object.fromEntries([...'0123456789'].flatMap(d => [[`Digit${d}`, ['digit', d]], [`Numpad${d}`, ['digit', d]]]));

// name → { back: action for Esc, keys: hotkeys, html(ctx, data), first: id to focus at first }
export const SCREENS = {
  title: {
    html: ({ save }) => `<div class="panel menu" id="title"><h1 class="logo">${t('Κιτρινάκι')}</h1><p class="sub">${t('Parkour με αμαξάκι')}</p>
      <div class="row">${btn('worlds', t('Παίξε'), { cls: 'wide' })}${btn('garage', t('Γκαράζ'))}${btn('minis', t('Μίνι παιχνίδια'))}${btn('wheel', `🎡 ${t('Τροχός')}${spinsLeft(save, dateSeed()) ? ` <i class="badge">${spinsLeft(save, dateSeed())}</i>` : ''}`)}${btn('trophies', t('Τρόπαια'))}${btn('settings', t('Ρυθμίσεις'), { cls: 'wide' })}</div>
      ${goalLine(save, true)}<div class="lang">${btn('lang', LANGUAGES[otherLanguage()])}</div></div>`,
  },

  wheel: {
    back: 'title',
    html: ({ save }, data) => wheel.html(save, data),
    after: (root, _, data, act) => wheel.after(root, data, act),
    first: () => 'spin',
  },

  login: {
    keys: { KeyR: 'loginDone' },
    html: (_, { day, reward, rewards }) => {
      const today = Math.min(day, rewards.length) - 1;
      const boxes = rewards.map((v, i) => `<div class="day ${i < today ? 'past' : i === today ? 'now' : 'next'}"><small>${t`Μέρα ${i + 1}`}</small><b>${i < today ? '✔' : `● ${v}`}</b></div>`).join('');
      return `<div class="panel menu" id="login"><h1>${t('Δώρο ημέρας!')}</h1><div class="days">${boxes}</div>
        <p class="streak">${t`Μέρα ${day} στη σειρά · ${`<em>● ${reward}</em>`}`}</p><div class="row">${btn('loginDone', t("Πάρ' το!"))}</div></div>`;
    },
  },

  trophies: {
    back: 'title',
    html: ({ save }) => {
      const st = save.stats, mg = save.minigames, got = Object.values(save.levels).reduce((n, l) => n + l.stars, 0);
      const rec = [
        ['Απόσταση', t`${(st.distance / 1000).toFixed(1)} χλμ`], ['Πίστες που έπαιξες', st.runs], ['Τερματισμοί', st.finishes],
        ['Εκρήξεις', st.explosions], ['Τούμπες', st.flips], ['Καλύτερη τούμπα', `×${st.bestFlip}`], ['Τέλειες προσγειώσεις', st.perfects],
        ['Νομίσματα', `● ${Math.floor(st.coinsEarned)}`], ['Αστέρια', `★ ${got}/${LEVEL_LIST.length * 3}`], ['Σειρά ημερών', save.meta.login.best],
        ['Μακροβούτι', mg.longjump.best ? t`${mg.longjump.best.toFixed(1)} μ` : '–'], ['Ακροβατικά', mg.stunt.best || '–'], ['Κυνήγι', mg.coinrush.best || '–'], ['Λάβα', mg.lava.best ? t`${mg.lava.best} μ` : '–'], ['Μπόουλινγκ', mg.bowling.best || '–'],
      ].map(([k, v]) => `<div><span>${t(k)}</span><b>${v}</b></div>`).join('');
      const done = ACHIEVEMENTS.filter(a => isDone(save, a)).length;
      const cards = ACHIEVEMENTS.map(a => {
        const ok = isDone(save, a), v = Math.min(a.goal, a.value(save));
        const body = ok ? `<b>🏆 ${t(a.name)}</b><span>+● ${a.reward}</span>`
          : `<b>${t(a.name)}</b><span>${t(a.desc)}</span><i class="pbar"><i style="width:${(v / a.goal) * 100}%"></i></i>`;
        return btn('noop', body, { cls: `card ach${ok ? ' done' : ''}`, hint: ok ? t(a.desc) : `${t(a.desc)} (${Math.floor(v)}/${a.goal})` });
      }).join('');
      return `<div class="panel menu" id="trophies"><h2>${t`Τρόπαια ${done}/${ACHIEVEMENTS.length}`}</h2>
        <div class="tcols"><div class="records">${rec}</div><div class="grid achs scroll">${cards}</div></div>
        <div class="gfoot">${btn('title', t('Πίσω'))}<p class="hint">&nbsp;</p></div></div>`;
    },
  },

  minis: {
    back: 'title',
    html: ({ save }) => `<div class="panel menu" id="minis"><h2>${t('Μίνι παιχνίδια')}</h2><div class="grid minis">${MINIGAMES.map(m => {
      const lock = m.locked?.(save);
      const goal = MEDALS[m.id] && nextMedal(save, m.id), hint = goal ? t`${t(m.hint)} Επόμενο μετάλλιο: ${goal}` : t(m.hint);
      return btn('mini', `<b>${t(m.name)}</b><span>${lock ? `🔒 ${lock}` : `${medals(medalOf(save, m.id))} ${m.best(save)}`}</span>`, { arg: m.id, disabled: !!lock, cls: 'card', hint });
    }).join('')}</div><p class="hint">&nbsp;</p><div class="row">${btn('title', t('Πίσω'))}</div></div>`,
  },

  ghosts: {
    back: 'minis',
    html: ({ save }) => {
      const cells = LEVEL_LIST.filter(l => save.minigames.ghosts[l.id]).map(l =>
        btn('ghostRace', `<b>${l.id}</b><span>${fmt(save.minigames.ghosts[l.id].time)}</span>`, { arg: l.id, cls: 'card lvl', hint: t(l.name) }));
      return `<div class="panel menu"><h2>${t('Διάλεξε πίστα')}</h2><div class="grid lvls scroll">${cells.join('')}</div>
        <p class="hint">&nbsp;</p><div class="row">${btn('minis', t('Πίσω'))}</div></div>`;
    },
  },

  miniresults: {
    back: 'minis', keys: { KeyR: 'miniAgain' },
    html: ({ save }, { res, total }) => `<div class="panel menu" id="finished"><h1>${res.title}</h1>${res.medal ? `<p class="medals">${medals(res.medal)}${res.fresh ? ` <em>${t('Νέο μετάλλιο!')} +${res.fresh} 🎡</em>` : ''}</p>` : ''}
      <p id="results">${res.lines.join('<br>')}${res.record ? `<br><em>${t('Νέο ρεκόρ!')}</em>` : ''}<br>${t`Κέρδισες ${`<em>● ${res.earned}</em>`} · Σύνολο ● ${total}`}${res.next ? `<br>${t`Επόμενο μετάλλιο στα ${res.next}`}` : ''}</p>
      ${goalLine(save)}<div class="row">${btn('miniAgain', t('Ξανά'))}${btn('minis', t('Μενού'))}</div></div>`,
    first: () => 'miniAgain',
  },

  worlds: {
    back: 'title',
    html: ({ save }) => `<div class="panel menu"><h2>${t('Διάλεξε κόσμο')}</h2><div class="grid cards">${WORLDS.map(w => {
      const open = worldOpen(save, w.id), has = worldLevels(w.id).length > 0;
      const { got, max } = worldStars(save, w.id);
      const info = open ? `★ ${got}/${max}` : has ? `🔒 ⚡${WORLD_POWER[w.id]}` : t('Σύντομα');
      return btn('world', `${thumb(w.id)}<b>${t(w.name)}</b><span>${info}</span>`, { arg: w.id, disabled: !open, cls: 'card' });
    }).join('')}</div>${powerLine(save) || `<p class="tip far">${t`Το πιο δυνατό σου αμάξι: ⚡${bestCar(save).power}`}</p>`}<div class="row">${btn('title', t('Πίσω'))}${btn('codes', t('Κωδικός πίστας'))}</div></div>`,
    after: root => root.querySelectorAll('.thumb').forEach(cv => drawThumb(cv, PALETTES[cv.dataset.world])),
  },

  codes: {
    back: 'worlds', keys: { ...DIGIT_KEYS, Backspace: 'codeDel', NumpadEnter: 'codeOk' },
    html: ({ save }, { code = '', msg = '', ok = false }) => {
      const boxes = [0, 1, 2, 3].map(i => `<i class="digit${i === code.length ? ' cur' : ''}">${code[i] ?? ''}</i>`).join('');
      const keys = [...'123456789'].map(d => btn('digit', d, { arg: d, cls: 'key' })).join('') +
        btn('codeDel', '⌫', { cls: 'key', hint: t('Σβήσιμο') }) + btn('digit', '0', { arg: '0', cls: 'key' }) + btn('codeOk', 'OK', { cls: 'key', disabled: code.length < 4 });
      const known = LEVEL_LIST.slice(1).filter(l => isUnlocked(save, l.id)).map(l => `<span><b>${l.id}</b> ${levelCode(l.id)}</span>`).join('');
      return `<div class="panel menu" id="codes"><h2>${t('Κωδικός πίστας')}</h2>
        <div class="ccols"><div><div class="digits">${boxes}</div><p class="tip${ok ? '' : ' far'}">${msg || t('Γράψε τον κωδικό μιας πίστας: ανοίγει αυτή και όλες πριν από αυτή.')}</p>
        <div class="keypad">${keys}</div></div>
        <div><p class="sub">${t('Οι κωδικοί σου')}</p><div class="known scroll">${known || `<span>${t('Τερμάτισε πίστες για να πάρεις κωδικούς.')}</span>`}</div></div></div>
        <div class="row">${btn('worlds', t('Πίσω'))}</div></div>`;
    },
    first: () => 'digit',
  },

  levels: {
    back: 'worlds',
    html: ({ save }, { world }) => {
      const w = WORLDS.find(x => x.id === world);
      const cells = worldLevels(world).map(l => {
        const rec = save.levels[l.id], open = isUnlocked(save, l.id);
        const n = l.id.split('-')[1], needs = levelNeeds(l), missing = missingNeeds(save, l).length > 0;
        const info = open ? `<span class="st">${stars(rec?.stars ?? 0)}</span><span>${rec?.bestTime ? fmt(rec.bestTime) : '–'}</span>` : '<span>🔒</span>';
        const icons = [needs.engine && `⚙${needs.engine}`, needs.grip && `◎${needs.grip}`, needs.suspension && `⇕${needs.suspension}`].filter(Boolean).join(' ');
        const badge = icons ? `<em class="need${missing ? ' miss' : ''}">${icons}</em>` : '';
        const hint = icons ? t`${t(l.name)} · θέλει ${needText(needs)} στο ${t(CARS[GATE_CAR].name)}` + (missing ? t(' (δεν το έχεις ακόμα)') : ' ✔') : t(l.name);
        return btn('level', `<b>${n}</b>${badge}${info}`, { arg: l.id, disabled: !open, cls: 'card lvl', hint });
      });
      return `<div class="panel menu"><h2>${t(w.name)}</h2><div class="grid lvls">${cells.join('')}</div>
        <p class="hint">&nbsp;</p><div class="row">${btn('worlds', t('Πίσω'))}${btn('garage', t('Γκαράζ'))}</div></div>`;
    },
  },

  garage: {
    back: 'closeGarage', keys: { ArrowLeft: 'carPrev', KeyA: 'carPrev', KeyQ: 'carPrev', PageUp: 'carPrev', ArrowRight: 'carNext', KeyD: 'carNext', KeyE: 'carNext', PageDown: 'carNext' },
    html: ({ save }, data) => garage.html(save, data),
    after: (root, { save }, data) => garage.after(root, save, data),
    first: () => 'upgrade',
  },

  paused: {
    back: 'resume', keys: { KeyP: 'resume' },
    html: (_, { mini, hasFlag }) => `<div class="panel menu" id="paused"><h1>${t('Παύση')}</h1><div class="col">
      ${btn('resume', t('Συνέχεια'))}${hasFlag ? btn('checkpoint', t('Από τη σημαία')) + btn('again', t('Από την αρχή')) : btn(mini ? 'miniAgain' : 'again', t('Ξανά'))}${mini ? btn('minis', t('Μίνι παιχνίδια')) : btn('levels', t('Πίστες'))}${btn('settings', t('Ρυθμίσεις'))}${btn('title', t('Μενού'))}</div></div>`,
  },

  results: {
    back: 'levels', keys: { KeyR: 'again', KeyN: 'next' },
    html: ({ save }, { r, rec, hasNext, total, nextId }) => `<div class="panel menu" id="finished"><h1>${t('Τερματισμός!')}</h1>
      <div id="stars">${[0, 1, 2].map(i => `<span class="${i < r.stars ? 'on' : 'off'}" style="animation-delay:${0.3 + i * 0.4}s">${i < r.stars ? '★' : '☆'}</span>`).join('')}</div>
      <p id="results">${t`Χρόνος ${fmt(r.time)} (στόχος ${fmt(r.targetTime)})`}${rec.newBestTime ? ` <em>${t('Νέο ρεκόρ!')}</em>` : ''}<br>
        ${t`Νομίσματα ${r.collected}/${r.total} · Μπόνους +${r.bonus}`}<br>
        ${t`Κέρδισες ${`<em>● ${rec.earned}</em>`} · Σύνολο ● ${total}`}</p>
      ${nextId ? `<p class="code">${t`Κωδικός για την πίστα ${nextId}: ${`<b>${levelCode(nextId)}</b>`}`}</p>` : ''}
      ${rec.worldDone ? `<p class="tip">${t('Τελείωσες τον κόσμο! +2 γύροι στον τροχό')} 🎡</p>` : ''}${powerLine(save) || goalLine(save)}
      <div class="row">${btn('again', t('Ξανά'))}${btn('levels', t('Πίστες'))}${!hasNext && powerBlock(save) ? btn('garage', t('Γκαράζ')) : btn('next', t('Επόμενη'), { disabled: !hasNext })}</div></div>`,
    first: ({ hasNext }) => (hasNext ? 'next' : 'again'),
  },

  lost: {
    // The first button is the one Enter presses: go on from the last flag if one was reached.
    back: 'levels', keys: { KeyR: 'checkpoint', KeyC: 'checkpoint' },
    html: (_, { hasFlag, advice }) => `<div class="panel menu" id="lost"><h1>${t('Έχασες!')}</h1>${advice ? `<p class="tip">${advice.text}</p>` : ''}<div class="row">
      ${hasFlag ? btn('checkpoint', `${t('Από τη σημαία')} <small class="kbd">(Enter)</small>`) + btn('again', t('Από την αρχή')) : btn('again', `${t('Ξανά')} <small class="kbd">(Enter)</small>`)}${advice?.garage ? btn('garage', t('Γκαράζ')) : btn('levels', t('Πίστες'))}</div></div>`,
  },

  settings: {
    back: 'closeSettings',
    html: ({ save, confirm }) => {
      const s = save.settings;
      const rows = VOLUMES.map(([key, label]) => `<div class="setting"><span>${t(label)}</span>
        ${btn('vol', '−', { arg: `${key}:-1`, cls: 'step' })}<span class="bar">${Array.from({ length: 10 }, (_, i) => `<i${i < Math.round(s[key] * 10) ? ' class="on"' : ''}></i>`).join('')}</span>
        ${btn('vol', '+', { arg: `${key}:1`, cls: 'step' })}<span class="pct">${pct(s[key])}</span></div>`).join('');
      const danger = confirm
        ? `<span class="ask">${t('Σίγουρα;')}</span> ${btn('wipe', t('Ναι, διαγραφή'))}${btn('wipeNo', t('Όχι'))}`
        : btn('wipeAsk', t('Διαγραφή προόδου'));
      return `<div class="panel menu"><h2>${t('Ρυθμίσεις')}</h2>${rows}
        <div class="pair"><div class="setting"><span>${t('Σίγαση')}</span>${btn('mute', t(s.muted ? 'Ναι' : 'Όχι'))}</div>
        <div class="setting"><span>${t('Γλώσσα')}${language() === 'en' ? '' : ' / Language'}</span>${btn('lang', LANGUAGES[language()])}</div>
        ${fullscreen.supported() ? `<div class="setting"><span>${t('Πλήρης οθόνη')}</span>${btn('fullscreen', t(fullscreen.active() ? 'Ναι' : 'Όχι'))}</div>` : ''}</div>
        ${fullscreen.needsHomeScreen() ? `<p class="tip">${t(fullscreen.HOME_SCREEN_TIP)}</p>` : ''}
        <div class="pair"><div class="row">${danger}</div><div class="row">${btn('closeSettings', t('Πίσω'))}</div></div></div>`;
    },
  },
};

export class Menus {
  constructor(root, save, onAction) {
    this.root = root;
    this.save = save;
    this.onAction = onAction;
    this.name = null;
    this.data = {};
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (b && !b.disabled) this.onAction(b.dataset.act, b.dataset.arg);
    });
    // Only a mouse that really moves takes the focus: a screen drawn again under a resting pointer also sends
    // mouse events, and they would pull the focus away from the arrow keys.
    let at = '';
    root.addEventListener('mousemove', e => {
      const now = `${e.clientX},${e.clientY}`, moved = now !== at;
      at = now;
      const b = e.target.closest('[data-act]');
      if (moved && b && !b.disabled && b !== this.focused()) this.setFocus(b);
    });
  }

  get visible() { return this.name !== null; }

  show(name, data = {}) {
    this.name = name;
    this.data = { confirm: false, ...data };
    this.render();
    this.setFocus(this.firstItem());
  }

  // The button a screen starts on.
  firstItem() {
    const first = SCREENS[this.name].first?.(this.data);
    return (first && this.root.querySelector(`[data-act="${first}"]:not(:disabled)`)) || this.items()[0];
  }

  hide() {
    this.name = null;
    this.root.replaceChildren();
  }

  // Redraw the current screen (after a setting changed), keeping the focused button.
  refresh(changes = {}, focusAct) {
    if (!this.name) return;
    const f = this.focused();
    const key = f && [f.dataset.act, f.dataset.arg];
    Object.assign(this.data, changes);
    this.render();
    const same = key && [...this.root.querySelectorAll('[data-act]')].find(b => !b.disabled && b.dataset.act === key[0] && b.dataset.arg === key[1]);
    this.setFocus((focusAct && this.root.querySelector(`[data-act="${focusAct}"]:not(:disabled)`)) || same || this.firstItem());
  }

  render() {
    const wallet = WALLET.has(this.name) ? `<div id="wallet">● ${this.save.coins - (this.data.spin?.coins ?? 0)}</div>` : '';
    const ctx = { save: this.save, confirm: this.data.confirm };
    this.root.innerHTML = withIcons(wallet + SCREENS[this.name].html(ctx, this.data));
    SCREENS[this.name].after?.(this.root, ctx, this.data, this.onAction);
    this.fit();
  }

  // Touch screens: the panel grows past the stage, over the empty sides, until it fills `space`.
  fit(space = this.space) {
    this.space = space;
    const panel = this.root.querySelector('.panel');
    if (!panel || !space) return;
    const wallet = this.root.querySelector('#menu > #wallet');
    if (wallet) panel.append(wallet);   // a grown panel would cover it
    panel.style.setProperty('--zoom', panelZoom(panel.offsetWidth, panel.offsetHeight, space.w, space.h));
  }

  // What the arrow keys go through; a `.mouse` button has a key of its own.
  items() { return [...this.root.querySelectorAll('[data-act]:not(:disabled):not(.mouse)')]; }
  focused() { return this.root.querySelector('.focus'); }

  setFocus(el) {
    this.focused()?.classList.remove('focus');
    if (!el) return;
    el.classList.add('focus');
    el.scrollIntoView({ block: 'nearest' });
    const hint = this.root.querySelector('.hint');
    if (hint) hint.textContent = el.dataset.hint || '\u00a0';
  }

  // The enabled button in the pressed direction, round and round (focus.js).
  move(dx, dy) {
    const items = this.items(), cur = items.indexOf(this.focused());
    this.setFocus(items[cur < 0 ? 0 : nextFocus(items.map(el => el.getBoundingClientRect()), cur, dx, dy)]);
  }

  // Returns true when the key was used.
  key(code) {
    if (!this.name) return false;
    const screen = SCREENS[this.name];
    if (screen.keys?.[code]) {
      const [act, arg] = [].concat(screen.keys[code], '');
      const b = this.root.querySelector(`[data-act="${act}"]`);
      if (!b?.disabled) this.onAction(act, arg);   // also without its button: R on the lost panel when there is no flag
    } else if (ARROWS[code]) this.move(...ARROWS[code]);
    else if (code === 'Enter' || code === 'Space') { this.focused()?.click(); }
    else if (code === 'Escape' && screen.back) this.onAction(screen.back, '');
    else return false;
    return true;
  }
}
