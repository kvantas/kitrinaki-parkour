// Garage rules over the save: unlocking, buying and selecting cars, buying upgrades.
// Pure functions; they change the save object and return { ok, reason? }.

import { CARS } from '../cars/specs.js';
import { UPGRADES, MAX_LEVEL, upgradePrice, applyUpgrades, carPower } from '../cars/upgrades.js';

const fail = reason => ({ ok: false, reason });

// Secret cars show up once their challenge is met (e.g. 50 flips), or once owned (cheat code).
export const owns = (save, id) => save.cars.owned.includes(id);
export const carUnlocked = (save, id) => {
  const s = CARS[id]?.secret;
  return !!CARS[id] && (!s || owns(save, id) || (save.stats[s.stat] ?? 0) >= s.count);
};

export function buyCar(save, id) {
  const car = CARS[id];
  if (!car) return fail('unknown');
  if (owns(save, id)) return fail('owned');
  if (!carUnlocked(save, id)) return fail('locked');
  if (save.coins < car.price) return fail('coins');
  save.coins -= car.price;
  save.cars.owned.push(id);
  return { ok: true };
}

export function selectCar(save, id) {
  if (!owns(save, id)) return fail('not-owned');
  save.cars.selected = id;
  return { ok: true };
}

const key = (carId, stat) => `${carId}.${stat}`;
export const upgradeLevel = (save, carId, stat) => save.upgrades[key(carId, stat)] ?? 0;
export const upgradeLevels = (save, carId) => Object.fromEntries(UPGRADES.map(u => [u.id, upgradeLevel(save, carId, u.id)]));

// Price of the next level, or null when maxed.
export function nextUpgradePrice(save, carId, stat) {
  const lvl = upgradeLevel(save, carId, stat);
  return lvl >= MAX_LEVEL ? null : upgradePrice(CARS[carId], lvl + 1);
}

export function buyUpgrade(save, carId, stat) {
  if (!CARS[carId] || !UPGRADES.some(u => u.id === stat)) return fail('unknown');
  if (!owns(save, carId)) return fail('not-owned');
  const price = nextUpgradePrice(save, carId, stat);
  if (price === null) return fail('max');
  if (save.coins < price) return fail('coins');
  save.coins -= price;
  save.upgrades[key(carId, stat)] = upgradeLevel(save, carId, stat) + 1;
  return { ok: true };
}

// Power (cars/upgrades.js) of a car with its bought upgrades, and of the best car in the garage → { id, power }.
export const powerOf = (save, id) => carPower(CARS[id], upgradeLevels(save, id));
export const bestCar = save => save.cars.owned.filter(id => CARS[id]).map(id => ({ id, power: powerOf(save, id) }))
  .reduce((a, b) => (b.power > a.power ? b : a));

// The spec to drive: a car (default: the selected one) with its bought upgrades.
export function carSpecFor(save, id = save.cars.selected) {
  const car = CARS[id] ?? CARS.kitrinaki;
  return applyUpgrades(car, upgradeLevels(save, car.id));
}
