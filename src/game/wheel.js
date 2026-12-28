// The lucky wheel: a free spin a day, and one for every ticket (medals, finished worlds, missions, the daily
// challenge). Every slice pays coins. Pure: the date (YYYYMMDD) and the random numbers are passed in.

import { earn } from './progress.js';

// Slices clockwise from the top: coins, and how often they come up.
export const SLICES = [
  { coins: 30, weight: 18 }, { coins: 100, weight: 9 }, { coins: 40, weight: 17 }, { coins: 200, weight: 5 },
  { coins: 25, weight: 18 }, { coins: 75, weight: 13 }, { coins: 50, weight: 17 }, { coins: 500, weight: 3 },
];

export const freeSpin = (save, today) => save.meta.wheel.last < today;
export const spinsLeft = (save, today) => save.meta.wheel.tickets + (freeSpin(save, today) ? 1 : 0);
export const addTickets = (save, n) => { save.meta.wheel.tickets += n; };

// Uses up a spin (the free one first) and pays it → { index, coins } or null when there is none left.
export function spin(save, today, rng) {
  const wheel = save.meta.wheel;
  if (freeSpin(save, today)) wheel.last = today;
  else if (wheel.tickets > 0) wheel.tickets--;
  else return null;
  let roll = rng() * SLICES.reduce((s, p) => s + p.weight, 0);
  const index = Math.max(0, SLICES.findIndex(p => (roll -= p.weight) < 0));
  save.stats.spins++;
  return { index, coins: earn(save, SLICES[index].coins) };
}
