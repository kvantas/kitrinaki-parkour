// Progress rules: what a result earns, and what is unlocked. Pure functions over the save object.

import { LEVEL_LIST } from '../levels/index.js';
import { codeOpens } from './codes.js';

export const STAR_BONUS = 10; // coins for each star earned for the first time

export const WORLDS = [
  { id: 1, name: 'Εξοχή' },
  { id: 2, name: 'Έρημος' },
  { id: 3, name: 'Χιόνια' },
  { id: 4, name: 'Πόλη' },
  { id: 5, name: 'Φεγγάρι' },
  { id: 6, name: 'Ηφαίστειο' },
];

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
  const rec = save.levels[levelId] ??= { stars: 0, bestTime: null, bestCoins: 0 };
  const newStars = Math.max(0, result.stars - rec.stars);
  const newBestTime = rec.bestTime === null || result.time < rec.bestTime;
  rec.stars = Math.max(rec.stars, result.stars);
  rec.bestCoins = Math.max(rec.bestCoins, result.collected);
  if (newBestTime) rec.bestTime = result.time;
  const earned = result.collected + result.bonus + STAR_BONUS * newStars;
  earn(save, earned);
  stats.finishes++;
  return { earned, newStars, newBestTime };
}

// A level opens when the one before it in its world is finished; a world opens
// when every level of the previous world is finished. A typed level code opens its level
// and every one before it (codes.js).
export function isUnlocked(save, levelId, list = LEVEL_LIST) {
  if (codeOpens(save, levelId, list)) return true;
  const world = worldOf(levelId);
  const levels = worldLevels(world, list);
  const i = levels.findIndex(l => l.id === levelId);
  if (i < 0) return false;
  if (i > 0) return starsOf(save, levels[i - 1].id) >= 1;
  if (world <= 1) return true;
  const prev = worldLevels(world - 1, list);
  return prev.length > 0 && prev.every(l => starsOf(save, l.id) >= 1);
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
