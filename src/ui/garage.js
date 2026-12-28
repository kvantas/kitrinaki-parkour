// Garage screen: pick, buy and upgrade cars. `html` builds the markup, `after` draws the preview
// canvas, `act` applies a button press to the save and returns what to change in the screen data.

import { CAR_LIST } from '../cars/specs.js';
import { UPGRADES, MAX_LEVEL, STAT_NAMES, carStats } from '../cars/upgrades.js';
import { carUnlocked, owns, buyCar, selectCar, upgradeLevel, nextUpgradePrice, buyUpgrade, carSpecFor, powerOf } from '../game/shop.js';
import { drawBody, getSprites, wheelFrame, makeCanvas } from '../render/sprites.js';
import { t } from '../core/i18n.js';

const PREVIEW = { w: 84, h: 39 }; // canvas pixels; 6 per em, so one pixel is one game pixel

const btn = (act, label, { arg = '', cls = '', disabled = false, hint = '' } = {}) =>
  `<button type="button" class="${cls}" data-act="${act}" data-arg="${arg}" data-hint="${hint}"${disabled ? ' disabled' : ''}>${label}</button>`;

const bars = (save, id) => {
  const base = carStats(carSpecFor({ ...save, upgrades: {} }, id)), now = carStats(carSpecFor(save, id));
  return Object.entries(STAT_NAMES).map(([k, name]) => `<div class="stat"><span>${t(name)}</span><span class="sbar">
    <i class="base" style="width:${base[k] * 100}%"></i><i class="up" style="width:${(now[k] - base[k]) * 100}%"></i></span></div>`).join('');
};

const pips = (level, flash) => `<span class="pips">${Array.from({ length: MAX_LEVEL }, (_, i) =>
  `<i class="${i < level ? 'on' : ''}${flash === 'good' && i === level - 1 ? ' flash' : ''}"></i>`).join('')}</span>`;

const upgradeRow = (save, car, u, flash) => {
  const level = upgradeLevel(save, car.id, u.id), price = nextUpgradePrice(save, car.id, u.id);
  const poor = price !== null && save.coins < price;
  const mark = flash?.stat === u.id ? flash.result : '';
  return `<div class="up-row ${mark}"><span>${t(u.name)}</span>${pips(level, mark)}
    ${btn('upgrade', price === null ? 'MAX' : `● ${price}`, { arg: u.id, disabled: price === null, cls: poor ? 'poor' : '', hint: t(u.desc) })}</div>`;
};

function carAction(save, car) {
  if (owns(save, car.id)) return `<p class="picked">✔ ${t('Επιλεγμένο')}</p>`;   // an owned car on show is the one you drive
  const short = car.price - save.coins;
  return `${btn('carBuy', car.price ? t`Αγόρασε ● ${car.price}` : t('Πάρε το!'), { cls: short > 0 ? 'poor' : '' })}
    <p class="note">${short > 0 ? t`Χρειάζεσαι ● ${short} ακόμα` : '&nbsp;'}</p>`;
}

export function html(save, { car: index, flash }) {
  const car = CAR_LIST[index], hidden = !carUnlocked(save, car.id);
  const left = hidden
    ? `<h2>???</h2><p class="desc">${t(car.secret.hint)} — ${Math.min(save.stats[car.secret.stat] ?? 0, car.secret.count)}/${car.secret.count}</p>`
    : `<h2>${t(car.name)} <span class="power">⚡${powerOf(save, car.id)}</span></h2><p class="desc">${t(car.desc)}</p><div class="stats">${bars(save, car.id)}</div>`;
  const right = hidden ? `<p class="desc">${t('Μυστικό αμαξάκι!')}</p>`
    : owns(save, car.id) ? `${carAction(save, car)}<div class="ups">${UPGRADES.map(u => upgradeRow(save, car, u, flash)).join('')}</div>`
    : carAction(save, car);
  return `<div class="panel menu" id="garage"><div class="gtop"><h2>${t('Γκαράζ')}</h2><span class="gcoins">● ${save.coins}</span></div>
    <div class="gcols"><div class="gleft"><div class="gview">${btn('carPrev', '◀ <i class="kbd">Q</i>', { cls: 'step mouse', hint: t('Προηγούμενο') })}
      <canvas id="preview" width="${PREVIEW.w}" height="${PREVIEW.h}"></canvas>${btn('carNext', '<i class="kbd">E</i> ▶', { cls: 'step mouse', hint: t('Επόμενο') })}</div>${left}</div>
    <div class="gright">${right}</div></div>
    <div class="gfoot">${btn('closeGarage', t('Πίσω'))}<p class="hint">&nbsp;</p></div></div>`;
}

// Draws the current car (a dark silhouette while it is still secret) at 2x when it fits.
export function after(root, save, { car: index }) {
  const car = CAR_LIST[index], s = getSprites(car);
  const wheel = wheelFrame(s, 0), r = wheel.width / 2;
  const half = s.carWidth / 2, [left, right] = [Math.min(...car.wheels.map(w => w.x * 16 - r), -half), Math.max(...car.wheels.map(w => w.x * 16 + r), half)];
  const top = -22, bottom = Math.max(...car.wheels.map(w => -w.y * 16 + r));
  const k = Math.max(1, Math.min(2, Math.floor(Math.min(PREVIEW.w / (right - left), PREVIEW.h / (bottom - top)))));
  const layer = makeCanvas(PREVIEW.w, PREVIEW.h), g = layer.getContext('2d');
  const cx = Math.round((PREVIEW.w - (right - left) * k) / 2 - left * k), cy = Math.round((PREVIEW.h - (bottom - top) * k) / 2 - top * k);
  g.imageSmoothingEnabled = false;
  g.setTransform(k, 0, 0, k, cx, cy);
  drawBody(g, s, 0, 0, 0, { face: owns(save, car.id) ? 'happy' : 'calm' });
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const w of car.wheels) g.drawImage(wheel, Math.round(cx + w.x * 16 * k - r * k), Math.round(cy - w.y * 16 * k - r * k), wheel.width * k, wheel.height * k);
  if (!carUnlocked(save, car.id)) {
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#120c1a';
    g.fillRect(0, 0, PREVIEW.w, PREVIEW.h);
  }
  const view = root.querySelector('#preview').getContext('2d');
  view.drawImage(layer, 0, 0);
}

// Applies a garage button. Returns the screen data to change (flash tells which row to animate).
// The car on show is selected at once if you own it, also right after buying it; a car you do not own
// leaves the selection as it was.
export function act(save, name, arg, { car: index }) {
  const n = CAR_LIST.length, id = CAR_LIST[index].id;
  if (name === 'carPrev' || name === 'carNext') {
    const car = (index + (name === 'carNext' ? 1 : n - 1)) % n;
    selectCar(save, CAR_LIST[car].id);
    return { car, flash: null };
  }
  const res = name === 'carBuy' ? buyCar(save, id) : buyUpgrade(save, id, arg);
  if (name === 'carBuy') selectCar(save, id);
  return { flash: { stat: name === 'upgrade' ? arg : null, result: res.ok ? 'good' : 'bad' } };
}
