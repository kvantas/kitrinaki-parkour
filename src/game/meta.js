// Meta rules: the daily login gift, achievements and the "what to buy next" hint.
// Pure over the save object; the date is passed in (YYYYMMDD int), never read here.

import { earn } from './progress.js';
import { ACHIEVEMENTS } from './achievements.js';
import { CAR_LIST } from '../cars/specs.js';
import { UPGRADES } from '../cars/upgrades.js';
import { carUnlocked, owns, nextUpgradePrice, upgradeLevel } from './shop.js';
import { dateSeed } from '../minigames/daily.js';

export const LOGIN_REWARDS = [20, 25, 30, 40, 50, 60, 80]; // day 1..7; later days pay the last one

export const loginReward = day => LOGIN_REWARDS[Math.min(day, LOGIN_REWARDS.length) - 1];

// The date seed of the day before `seed` (real calendar: month and year ends, leap years).
export const previousDay = seed =>
  dateSeed(new Date(Math.floor(seed / 10000), Math.floor(seed / 100) % 100 - 1, (seed % 100) - 1));

// Pays today's gift once. Returns null when it was already claimed.
export function claimLogin(save, today) {
  const login = save.meta.login;
  if (login.last >= today) return null;
  login.streak = login.last === previousDay(today) ? login.streak + 1 : 1;
  login.best = Math.max(login.best, login.streak);
  login.last = today;
  const reward = earn(save, loginReward(login.streak));
  return { day: login.streak, reward, rewards: [...LOGIN_REWARDS] };
}

export const isDone = (save, ach) => ach.value(save) >= ach.goal;

// Marks and pays every achievement reached since the last call. Returns the new ones.
export function checkAchievements(save) {
  const done = save.meta.achievements, fresh = [];
  for (const ach of ACHIEVEMENTS) {
    if (done.includes(ach.id) || !isDone(save, ach)) continue;
    done.push(ach.id);
    earn(save, ach.reward);
    fresh.push(ach);
  }
  return fresh;
}

// The cheapest thing to buy next: an upgrade of the selected car or an unlocked car not owned yet.
// → { label, price, short (coins missing, 0 = affordable), car, stat? } or null.
export function nextGoal(save) {
  const car = CAR_LIST.find(c => c.id === save.cars.selected);
  const options = CAR_LIST.filter(c => carUnlocked(save, c.id) && !owns(save, c.id)).map(c => ({ label: c.name, price: c.price, car: c.id }));
  for (const u of UPGRADES) {
    const price = nextUpgradePrice(save, car.id, u.id);
    if (price !== null) options.push({ label: `${u.name} ${upgradeLevel(save, car.id, u.id) + 1} (${car.name})`, price, car: car.id, stat: u.id });
  }
  if (!options.length) return null;
  const best = options.reduce((a, b) => (b.price < a.price ? b : a));
  return { ...best, short: Math.max(0, best.price - save.coins) };
}

// The long-term goal: the cheapest car you can buy but do not own yet → { label, price, have } or null.
export function nextCar(save) {
  const cars = CAR_LIST.filter(c => c.price > 0 && carUnlocked(save, c.id) && !owns(save, c.id));
  if (!cars.length) return null;
  const car = cars.reduce((a, b) => (b.price < a.price ? b : a));
  return { label: car.name, price: car.price, have: Math.min(save.coins, car.price) };
}

// Greek line for the screens.
export function goalText(goal) {
  if (!goal) return '';
  return goal.short ? `Επόμενο: ${goal.label} — λείπουν ● ${goal.short}` : `Μπορείς να πάρεις: ${goal.label}!`;
}

// Savings line for the next car, shown when the next goal is something else.
export const carText = car => (car ? `Κουμπαράς για ${car.label}: ● ${car.have}/${car.price}` : '');
