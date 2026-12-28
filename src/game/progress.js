// Progress rules: what a result earns, and what is unlocked. Pure functions over the save object.

import { LEVEL_LIST } from '../levels/index.js';
import { codeOpens } from './codes.js';
import { bestCar } from './shop.js';
import { addTickets } from './wheel.js';

export const STAR_BONUS = 10; // coins for each star earned for the first time
const WORLD_TICKETS = 2;      // spins of the lucky wheel for the last level of a world

export const WORLDS = [
  { id: 1, name: 'Εξοχή' },
  { id: 2, name: 'Έρημος' },
  { id: 3, name: 'Χιόνια' },
  { id: 4, name: 'Πόλη' },
  { id: 5, name: 'Φεγγάρι' },
  { id: 6, name: 'Ηφαίστειο' },
];

// Power (cars/upgrades.js carPower) one of your cars needs for a world to open. A dear enough car has it from
// new; the Κιτρινάκι (10) gets there with 2, 5, 9, 13 and 16 of its 20 driving upgrades.
export const WORLD_POWER = { 1: 0, 2: 12, 3: 15, 4: 19, 5: 23, 6: 26 };

export const worldOf = levelId => Number(String(levelId).split('-')[0]);
export const worldLevels = (world, list = LEVEL_LIST) => list.filter(l => worldOf(l.id) === world);
const starsOf = (save, id) => save.levels[id]?.stars ?? 0;

// Every coin the player gets goes through here (it also counts in the stats).
export function earn(save, amount) {
  save.coins += amount;
  save.stats.coinsEarned += amount;
  return amount;
}

// Stores a finished or lost run. A loss earns nothing.
export function recordResult(save, levelId, result) {
  const stats = save.stats;
  if (!result.finished) {
    stats.explosions++;
    return { earned: 0, newStars: 0, newBestTime: false };
  }
  const wasDone = worldFinished(save, worldOf(levelId), LEVEL_LIST);
  const rec = save.levels[levelId] ??= { stars: 0, bestTime: null, bestCoins: 0 };
  const newStars = Math.max(0, result.stars - rec.stars);
  const newBestTime = rec.bestTime === null || result.time < rec.bestTime;
  rec.stars = Math.max(rec.stars, result.stars);
  rec.bestCoins = Math.max(rec.bestCoins, result.collected);
  if (newBestTime) rec.bestTime = result.time;
  const earned = result.collected + result.bonus + STAR_BONUS * newStars;
  earn(save, earned);
  stats.finishes++;
  stats.newStars += newStars;
  const world = worldOf(levelId), worldDone = !wasDone && worldFinished(save, world, LEVEL_LIST);
  if (worldDone) addTickets(save, WORLD_TICKETS);
  return { earned, newStars, newBestTime, worldDone };
}

// A level opens when the one before it in its world is finished; a world opens
// when every level of the previous world is finished and one of your cars has WORLD_POWER. A typed level code opens its level
// and every one before it (codes.js).
export function isUnlocked(save, levelId, list = LEVEL_LIST) {
  if (codeOpens(save, levelId, list)) return true;
  const world = worldOf(levelId);
  const levels = worldLevels(world, list);
  const i = levels.findIndex(l => l.id === levelId);
  if (i < 0) return false;
  if (i > 0) return starsOf(save, levels[i - 1].id) >= 1;
  if (world <= 1 || levels.some(l => starsOf(save, l.id) >= 1)) return true;   // a world you have played stays open
  return worldFinished(save, world - 1, list) && !lacksPower(save, world);
}

const worldFinished = (save, world, list) => {
  const levels = worldLevels(world, list);
  return levels.length > 0 && levels.every(l => starsOf(save, l.id) >= 1);
};
const lacksPower = (save, world) => bestCar(save).power < WORLD_POWER[world];

// The world that only waits for a better car: its previous one is finished → { world, need, have } or null.
export function powerBlock(save, list = LEVEL_LIST) {
  const w = WORLDS.find(({ id }) => id > 1 && worldLevels(id, list).length && !worldOpen(save, id, list));
  return w && worldFinished(save, w.id - 1, list) && lacksPower(save, w.id)
    ? { world: w.id, need: WORLD_POWER[w.id], have: bestCar(save).power } : null;
}

export const worldStars = (save, world, list = LEVEL_LIST) => {
  const levels = worldLevels(world, list);
  return { got: levels.reduce((n, l) => n + starsOf(save, l.id), 0), max: levels.length * 3 };
};

// A world is enterable when it has levels and its first one is unlocked.
export const worldOpen = (save, world, list = LEVEL_LIST) => {
  const first = worldLevels(world, list)[0];
  return !!first && isUnlocked(save, first.id, list);
};
