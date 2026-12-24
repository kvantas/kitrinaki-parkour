// DOM menus drawn over the canvas. Pure view: buttons carry data-act / data-arg and are
// reported through onAction(act, arg). Works with mouse, touch and keyboard (a visible
// focus highlight moves with the arrow keys; Enter/Space select, Esc goes back).

import { PALETTES } from '../render/palettes.js';
import { withIcons } from '../render/icons.js';
import { drawThumb } from '../render/thumbs.js';
import * as garage from './garage.js';
import * as fullscreen from './fullscreen.js';
import { WORLDS, worldLevels, worldStars, worldOpen, isUnlocked } from '../game/progress.js';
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

const thumb = world => `<canvas class="thumb" data-world="${world}" width="128" height="56"></canvas>`;

const VOLUMES = [['master', 'Ήχος γενικά'], ['music', 'Μουσική'], ['sfx', 'Εφέ']];
const ARROWS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
const WALLET = new Set(['title', 'worlds', 'levels', 'paused', 'settings', 'minis', 'ghosts']);
const DIGIT_KEYS = Object.fromEntries([...'0123456789'].flatMap(d => [[`Digit${d}`, ['digit', d]], [`Numpad${d}`, ['digit', d]]]));

// name → { back: action for Esc, keys: hotkeys, html(ctx, data), first: id to focus at first }
export const SCREENS = {
  title: {
    html: ({ save }) => `<div class="panel menu" id="title"><h1 class="logo">Κιτρινάκι</h1><p class="sub">Parkour με αμαξάκι</p>
      <div class="row">${btn('worlds', 'Παίξε', { cls: 'wide' })}${btn('garage', 'Γκαράζ')}${btn('minis', 'Μίνι παιχνίδια')}${btn('trophies', 'Τρόπαια')}${btn('settings', 'Ρυθμίσεις')}</div>
      ${goalLine(save, true)}</div>`,
  },

  login: {
    keys: { KeyR: 'loginDone' },
    html: (_, { day, reward, rewards }) => {
      const today = Math.min(day, rewards.length) - 1;
      const boxes = rewards.map((v, i) => `<div class="day ${i < today ? 'past' : i === today ? 'now' : 'next'}"><small>Μέρα ${i + 1}</small><b>${i < today ? '✔' : `● ${v}`}</b></div>`).join('');
      return `<div class="panel menu" id="login"><h1>Δώρο ημέρας!</h1><div class="days">${boxes}</div>
        <p class="streak">Μέρα ${day} στη σειρά · <em>● ${reward}</em></p><div class="row">${btn('loginDone', 'Πάρ\' το!')}</div></div>`;
    },
  },

  trophies: {
    back: 'title',
    html: ({ save }) => {
      const st = save.stats, mg = save.minigames, got = Object.values(save.levels).reduce((n, l) => n + l.stars, 0);
      const rec = [
        ['Απόσταση', `${(st.distance / 1000).toFixed(1)} χλμ`], ['Πίστες που έπαιξες', st.runs], ['Τερματισμοί', st.finishes],
        ['Εκρήξεις', st.explosions], ['Τούμπες', st.flips], ['Καλύτερη τούμπα', `×${st.bestFlip}`], ['Τέλειες προσγειώσεις', st.perfects],
        ['Νομίσματα', `● ${Math.floor(st.coinsEarned)}`], ['Αστέρια', `★ ${got}/${LEVEL_LIST.length * 3}`], ['Σειρά ημερών', save.meta.login.best],
        ['Μακροβούτι', mg.longjump.best ? `${mg.longjump.best.toFixed(1)} μ` : '–'], ['Ακροβατικά', mg.stunt.best || '–'], ['Κυνήγι', mg.coinrush.bestCoins ? `● ${mg.coinrush.bestCoins}` : '–'],
      ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
      const done = ACHIEVEMENTS.filter(a => isDone(save, a)).length;
      const cards = ACHIEVEMENTS.map(a => {
        const ok = isDone(save, a), v = Math.min(a.goal, a.value(save));
        const body = ok ? `<b>🏆 ${a.name}</b><span>+● ${a.reward}</span>`
          : `<b>${a.name}</b><span>${a.desc}</span><i class="pbar"><i style="width:${(v / a.goal) * 100}%"></i></i>`;
        return btn('noop', body, { cls: `card ach${ok ? ' done' : ''}`, hint: ok ? a.desc : `${a.desc} (${Math.floor(v)}/${a.goal})` });
      }).join('');
      return `<div class="panel menu" id="trophies"><h2>Τρόπαια ${done}/${ACHIEVEMENTS.length}</h2>
        <div class="tcols"><div class="records">${rec}</div><div class="grid achs scroll">${cards}</div></div>
        <div class="gfoot">${btn('title', 'Πίσω')}<p class="hint">&nbsp;</p></div></div>`;
    },
  },

  minis: {
    back: 'title',
    html: ({ save }) => `<div class="panel menu" id="minis"><h2>Μίνι παιχνίδια</h2><div class="grid minis">${MINIGAMES.map(m => {
      const lock = m.locked?.(save);
      return btn('mini', `<b>${m.name}</b><span>${lock ? `🔒 ${lock}` : m.best(save)}</span>`, { arg: m.id, disabled: !!lock, cls: 'card', hint: m.hint });
    }).join('')}</div><p class="hint">&nbsp;</p><div class="row">${btn('title', 'Πίσω')}</div></div>`,
  },

  ghosts: {
    back: 'minis',
    html: ({ save }) => {
      const cells = LEVEL_LIST.filter(l => save.minigames.ghosts[l.id]).map(l =>
        btn('ghostRace', `<b>${l.id}</b><span>${fmt(save.minigames.ghosts[l.id].time)}</span>`, { arg: l.id, cls: 'card lvl', hint: l.name }));
      return `<div class="panel menu"><h2>Διάλεξε πίστα</h2><div class="grid lvls scroll">${cells.join('')}</div>
        <p class="hint">&nbsp;</p><div class="row">${btn('minis', 'Πίσω')}</div></div>`;
    },
  },

  miniresults: {
    back: 'minis', keys: { KeyR: 'miniAgain' },
    html: ({ save }, { res, total }) => `<div class="panel menu" id="finished"><h1>${res.title}</h1>
      <p id="results">${res.lines.join('<br>')}${res.record ? '<br><em>Νέο ρεκόρ!</em>' : ''}<br>Κέρδισες <em>● ${res.earned}</em> · Σύνολο ● ${total}</p>
      ${goalLine(save)}<div class="row">${btn('miniAgain', 'Ξανά')}${btn('minis', 'Μενού')}</div></div>`,
    first: () => 'miniAgain',
  },

  worlds: {
    back: 'title',
    html: ({ save }) => `<div class="panel menu"><h2>Διάλεξε κόσμο</h2><div class="grid cards">${WORLDS.map(w => {
      const open = worldOpen(save, w.id), has = worldLevels(w.id).length > 0;
      const { got, max } = worldStars(save, w.id);
      const info = open ? `★ ${got}/${max}` : has ? '🔒' : 'Σύντομα';
      return btn('world', `${thumb(w.id)}<b>${w.name}</b><span>${info}</span>`, { arg: w.id, disabled: !open, cls: 'card' });
    }).join('')}</div><div class="row">${btn('title', 'Πίσω')}${btn('codes', 'Κωδικός πίστας')}</div></div>`,
    after: root => root.querySelectorAll('.thumb').forEach(cv => drawThumb(cv, PALETTES[cv.dataset.world])),
  },

  codes: {
    back: 'worlds', keys: { ...DIGIT_KEYS, Backspace: 'codeDel', NumpadEnter: 'codeOk' },
    html: ({ save }, { code = '', msg = '', ok = false }) => {
      const boxes = [0, 1, 2, 3].map(i => `<i class="digit${i === code.length ? ' cur' : ''}">${code[i] ?? ''}</i>`).join('');
      const keys = [...'123456789'].map(d => btn('digit', d, { arg: d, cls: 'key' })).join('') +
        btn('codeDel', '⌫', { cls: 'key', hint: 'Σβήσιμο' }) + btn('digit', '0', { arg: '0', cls: 'key' }) + btn('codeOk', 'OK', { cls: 'key', disabled: code.length < 4 });
      const known = LEVEL_LIST.slice(1).filter(l => isUnlocked(save, l.id)).map(l => `<span><b>${l.id}</b> ${levelCode(l.id)}</span>`).join('');
      return `<div class="panel menu" id="codes"><h2>Κωδικός πίστας</h2>
        <div class="ccols"><div><div class="digits">${boxes}</div><p class="tip${ok ? '' : ' far'}">${msg || 'Γράψε τον κωδικό μιας πίστας: ανοίγει αυτή και όλες πριν από αυτή.'}</p>
        <div class="keypad">${keys}</div></div>
        <div><p class="sub">Οι κωδικοί σου</p><div class="known scroll">${known || '<span>Τερμάτισε πίστες για να πάρεις κωδικούς.</span>'}</div></div></div>
        <div class="row">${btn('worlds', 'Πίσω')}</div></div>`;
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
        const hint = icons ? `${l.name} · θέλει ${needText(needs)} στο ${CARS[GATE_CAR].name}${missing ? ' (δεν το έχεις ακόμα)' : ' ✔'}` : l.name;
        return btn('level', `<b>${n}</b>${badge}${info}`, { arg: l.id, disabled: !open, cls: 'card lvl', hint });
      });
      return `<div class="panel menu"><h2>${w.name}</h2><div class="grid lvls">${cells.join('')}</div>
        <p class="hint">&nbsp;</p><div class="row">${btn('worlds', 'Πίσω')}${btn('garage', 'Γκαράζ')}</div></div>`;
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
    html: (_, { mini }) => `<div class="panel menu"><h1>Παύση</h1><div class="col">
      ${btn('resume', 'Συνέχεια')}${btn(mini ? 'miniAgain' : 'again', 'Ξανά')}${mini ? btn('minis', 'Μίνι παιχνίδια') : btn('levels', 'Πίστες')}${btn('settings', 'Ρυθμίσεις')}${btn('title', 'Μενού')}</div></div>`,
  },

  results: {
    back: 'levels', keys: { KeyR: 'again', KeyN: 'next' },
    html: ({ save }, { r, rec, hasNext, total, nextId }) => `<div class="panel menu" id="finished"><h1>Τερματισμός!</h1>
      <div id="stars">${[0, 1, 2].map(i => `<span class="${i < r.stars ? 'on' : 'off'}" style="animation-delay:${0.3 + i * 0.4}s">${i < r.stars ? '★' : '☆'}</span>`).join('')}</div>
      <p id="results">Χρόνος ${fmt(r.time)} (στόχος ${fmt(r.targetTime)})${rec.newBestTime ? ' <em>Νέο ρεκόρ!</em>' : ''}<br>
        Νομίσματα ${r.collected}/${r.total} · Μπόνους +${r.bonus}<br>
        Κέρδισες <em>● ${rec.earned}</em> · Σύνολο ● ${total}</p>
      ${nextId ? `<p class="code">Κωδικός για την πίστα ${nextId}: <b>${levelCode(nextId)}</b></p>` : ''}
      ${goalLine(save)}
      <div class="row">${btn('again', 'Ξανά')}${btn('levels', 'Πίστες')}${btn('next', 'Επόμενη', { disabled: !hasNext })}</div></div>`,
    first: ({ hasNext }) => (hasNext ? 'next' : 'again'),
  },

  lost: {
    back: 'levels', keys: { KeyR: 'again', KeyC: 'checkpoint' },
    html: (_, { checkpoint, advice }) => `<div class="panel menu" id="lost"><h1>Έχασες!</h1>${advice ? `<p class="tip">${advice.text}</p>` : ''}<div class="row">
      ${btn('again', 'Ξανά <small class="kbd">(Enter)</small>')}${checkpoint ? btn('checkpoint', 'Από τη σημαία <small class="kbd">(C)</small>') : ''}${advice?.garage ? btn('garage', 'Γκαράζ') : btn('levels', 'Πίστες')}</div></div>`,
  },

  settings: {
    back: 'closeSettings',
    html: ({ save, confirm }) => {
      const s = save.settings;
      const rows = VOLUMES.map(([key, label]) => `<div class="setting"><span>${label}</span>
        ${btn('vol', '−', { arg: `${key}:-1`, cls: 'step' })}<span class="bar">${Array.from({ length: 10 }, (_, i) => `<i${i < Math.round(s[key] * 10) ? ' class="on"' : ''}></i>`).join('')}</span>
        ${btn('vol', '+', { arg: `${key}:1`, cls: 'step' })}<span class="pct">${pct(s[key])}</span></div>`).join('');
      const danger = confirm
        ? `<span class="ask">Σίγουρα;</span> ${btn('wipe', 'Ναι, διαγραφή')}${btn('wipeNo', 'Όχι')}`
        : btn('wipeAsk', 'Διαγραφή προόδου');
      return `<div class="panel menu"><h2>Ρυθμίσεις</h2>${rows}
        <div class="pair"><div class="setting"><span>Σίγαση</span>${btn('mute', s.muted ? 'Ναι' : 'Όχι')}</div>
        ${fullscreen.supported() ? `<div class="setting"><span>Πλήρης οθόνη</span>${btn('fullscreen', fullscreen.active() ? 'Ναι' : 'Όχι')}</div>` : ''}</div>
        <div class="pair"><div class="row">${danger}</div><div class="row">${btn('closeSettings', 'Πίσω')}</div></div></div>`;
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
    root.addEventListener('mouseover', e => {
      const b = e.target.closest('[data-act]');
      if (b && !b.disabled) this.setFocus(b);
    });
  }

  get visible() { return this.name !== null; }

  show(name, data = {}) {
    this.name = name;
    this.data = { confirm: false, ...data };
    this.render();
    const first = SCREENS[name].first?.(this.data);
    this.setFocus((first && this.root.querySelector(`[data-act="${first}"]`)) || this.items()[0]);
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
    this.setFocus((focusAct && this.root.querySelector(`[data-act="${focusAct}"]`)) || same || this.items()[0]);
  }

  render() {
    const wallet = WALLET.has(this.name) ? `<div id="wallet">● ${this.save.coins}</div>` : '';
    const ctx = { save: this.save, confirm: this.data.confirm };
    this.root.innerHTML = withIcons(wallet + SCREENS[this.name].html(ctx, this.data));
    SCREENS[this.name].after?.(this.root, ctx, this.data);
  }

  items() { return [...this.root.querySelectorAll('[data-act]:not(:disabled)')]; }
  focused() { return this.root.querySelector('.focus'); }

  setFocus(el) {
    this.focused()?.classList.remove('focus');
    if (!el) return;
    el.classList.add('focus');
    el.scrollIntoView({ block: 'nearest' });
    const hint = this.root.querySelector('.hint');
    if (hint) hint.textContent = el.dataset.hint || '\u00a0';
  }

  // Nearest enabled button in the pressed direction.
  move(dx, dy) {
    const cur = this.focused();
    const items = this.items();
    if (!cur) return this.setFocus(items[0]);
    const c = centre(cur);
    let best = null, bestScore = Infinity;
    for (const el of items) {
      if (el === cur) continue;
      const p = centre(el), mx = (p.x - c.x) * dx, my = (p.y - c.y) * dy;
      const along = dx ? mx : my, across = dx ? Math.abs(p.y - c.y) : Math.abs(p.x - c.x);
      if (along <= 1) continue;
      const score = along + across * 3;
      if (score < bestScore) { best = el; bestScore = score; }
    }
    if (best) this.setFocus(best);
  }

  // Returns true when the key was used.
  key(code) {
    if (!this.name) return false;
    const screen = SCREENS[this.name];
    if (screen.keys?.[code]) {
      const [act, arg] = [].concat(screen.keys[code], '');
      const b = this.root.querySelector(`[data-act="${act}"]`);
      if (b && !b.disabled) this.onAction(act, arg);
    } else if (ARROWS[code]) this.move(...ARROWS[code]);
    else if (code === 'Enter' || code === 'Space') { this.focused()?.click(); }
    else if (code === 'Escape' && screen.back) this.onAction(screen.back, '');
    else return false;
    return true;
  }
}

function centre(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
