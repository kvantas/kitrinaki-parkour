// Garage screen: pick, buy and upgrade cars. `html` builds the markup, `after` draws the preview
// canvas, `act` applies a button press to the save and returns what to change in the screen data.

import { CAR_LIST } from '../cars/specs.js';
import { UPGRADES, MAX_LEVEL, STAT_NAMES, carStats } from '../cars/upgrades.js';
import { carUnlocked, owns, buyCar, selectCar, upgradeLevel, nextUpgradePrice, buyUpgrade, carSpecFor } from '../game/shop.js';
import { getSprites, wheelFrame, makeCanvas } from '../render/sprites.js';

const PREVIEW = { w: 84, h: 39 }; // canvas pixels; 6 per em, so one pixel is one game pixel

const btn = (act, label, { arg = '', cls = '', disabled = false, hint = '' } = {}) =>
  `<button type="button" class="${cls}" data-act="${act}" data-arg="${arg}" data-hint="${hint}"${disabled ? ' disabled' : ''}>${label}</button>`;

const bars = (save, id) => {
  const base = carStats(carSpecFor({ ...save, upgrades: {} }, id)), now = carStats(carSpecFor(save, id));
  return Object.entries(STAT_NAMES).map(([k, name]) => `<div class="stat"><span>${name}</span><span class="sbar">
    <i class="base" style="width:${base[k] * 100}%"></i><i class="up" style="width:${(now[k] - base[k]) * 100}%"></i></span></div>`).join('');
};

const pips = (level, flash) => `<span class="pips">${Array.from({ length: MAX_LEVEL }, (_, i) =>
  `<i class="${i < level ? 'on' : ''}${flash === 'good' && i === level - 1 ? ' flash' : ''}"></i>`).join('')}</span>`;

const upgradeRow = (save, car, u, flash) => {
  const level = upgradeLevel(save, car.id, u.id), price = nextUpgradePrice(save, car.id, u.id);
  const poor = price !== null && save.coins < price;
  const mark = flash?.stat === u.id ? flash.result : '';
  return `<div class="up-row ${mark}"><span>${u.name}</span>${pips(level, mark)}
    ${btn('upgrade', price === null ? 'MAX' : `● ${price}`, { arg: u.id, disabled: price === null, cls: poor ? 'poor' : '', hint: u.desc })}</div>`;
};

function carAction(save, car) {
  if (owns(save, car.id)) {
    const picked = save.cars.selected === car.id;
    return btn('carPick', picked ? 'Επιλεγμένο' : 'Οδήγησέ το', { disabled: picked });
  }
  const short = car.price - save.coins;
  return `${btn('carBuy', car.price ? `Αγόρασε ● ${car.price}` : 'Πάρε το!', { cls: short > 0 ? 'poor' : '' })}
    <p class="note">${short > 0 ? `Χρειάζεσαι ● ${short} ακόμα` : '&nbsp;'}</p>`;
}

export function html(save, { car: index, flash }) {
  const car = CAR_LIST[index], hidden = !carUnlocked(save, car.id);
  const left = hidden
    ? `<h2>???</h2><p class="desc">${car.secret.hint} — ${Math.min(save.stats[car.secret.stat] ?? 0, car.secret.count)}/${car.secret.count}</p>`
    : `<h2>${car.name}</h2><p class="desc">${car.desc}</p><div class="stats">${bars(save, car.id)}</div>`;
  const right = hidden ? '<p class="desc">Μυστικό αμαξάκι!</p>'
    : owns(save, car.id) ? `${carAction(save, car)}<div class="ups">${UPGRADES.map(u => upgradeRow(save, car, u, flash)).join('')}</div>`
    : carAction(save, car);
  return `<div class="panel menu" id="garage"><div class="gtop"><h2>Γκαράζ</h2><span class="gcoins">● ${save.coins}</span></div>
    <div class="gcols"><div class="gleft"><div class="gview">${btn('carPrev', '◀ Q', { cls: 'step', hint: 'Προηγούμενο' })}
      <canvas id="preview" width="${PREVIEW.w}" height="${PREVIEW.h}"></canvas>${btn('carNext', 'E ▶', { cls: 'step', hint: 'Επόμενο' })}</div>${left}</div>
    <div class="gright">${right}</div></div>
    <div class="gfoot">${btn('closeGarage', 'Πίσω')}<p class="hint">&nbsp;</p></div></div>`;
}

// Draws the current car (a dark silhouette while it is still secret) at 2x when it fits.
export function after(root, save, { car: index }) {
  const car = CAR_LIST[index], s = getSprites(car);
  const wheel = wheelFrame(s, 0), r = wheel.width / 2;
  const [left, right] = [Math.min(...car.wheels.map(w => w.x * 16 - r), -s.carOrigin.x), Math.max(...car.wheels.map(w => w.x * 16 + r), s.car.width - s.carOrigin.x)];
  const top = -s.carOrigin.y, bottom = Math.max(...car.wheels.map(w => -w.y * 16 + r), s.car.height - s.carOrigin.y);
  const k = Math.max(1, Math.min(2, Math.floor(Math.min(PREVIEW.w / (right - left), PREVIEW.h / (bottom - top)))));
  const layer = makeCanvas(PREVIEW.w, PREVIEW.h), g = layer.getContext('2d');
  const cx = Math.round((PREVIEW.w - (right - left) * k) / 2 - left * k), cy = Math.round((PREVIEW.h - (bottom - top) * k) / 2 - top * k);
  g.imageSmoothingEnabled = false;
  g.drawImage(s.car, cx - s.carOrigin.x * k, cy - s.carOrigin.y * k, s.car.width * k, s.car.height * k);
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
export function act(save, name, arg, { car: index }) {
  const n = CAR_LIST.length, id = CAR_LIST[index].id;
  if (name === 'carPrev' || name === 'carNext') return { car: (index + (name === 'carNext' ? 1 : n - 1)) % n, flash: null };
  const res = name === 'carPick' ? selectCar(save, id) : name === 'carBuy' ? buyCar(save, id) : buyUpgrade(save, id, arg);
  return { flash: { stat: name === 'upgrade' ? arg : null, result: res.ok ? 'good' : 'bad' } };
}

// True when this run's coins made something in the garage newly affordable.
export function newlyAffordable(save, before) {
  const prices = CAR_LIST.filter(c => carUnlocked(save, c.id) && !owns(save, c.id)).map(c => c.price);
  for (const u of UPGRADES) prices.push(nextUpgradePrice(save, save.cars.selected, u.id));
  return prices.some(p => p !== null && p > before && p <= save.coins);
}
