// Medals of the mini-games: what there is to play for. Each score table is [bronze, silver, gold], set with the bot
// (tools/medals.mjs): bronze is for a new Κιτρινάκι, silver for a car half upgraded, gold for one of the best cars.
// A medal pays once, with coins and a spin of the lucky wheel.

import { earn } from '../game/progress.js';
import { addTickets } from '../game/wheel.js';

export const MEDALS = {
  longjump: [45, 80, 115],
  coinrush: [800, 1700, 2600],
  stunt: [800, 2500, 6000],
  lava: [900, 1700, 2600],
  bowling: [8, 20, 32],
};
export const MEDAL_PAY = [30, 60, 120];
export const MEDAL_ICONS = ['🥉', '🥈', '🥇'];

export const medalFor = (id, score) => MEDALS[id].filter(v => score >= v).length;
export const medalOf = (save, id) => save.minigames.medals[id] ?? 0;
export const medalCount = save => Object.values(save.minigames.medals).reduce((a, b) => a + b, 0);

// The score of the next medal the player does not have yet, or null with the gold one.
export const nextMedal = (save, id) => MEDALS[id][medalOf(save, id)] ?? null;

// Pays a finished game: `coins` for playing, and the medals its score reaches for the first time.
// → { earned, medal (0..3, of this score), fresh (new ones), next (score of the next one to win, or null) }
export function withMedals(save, id, score, coins) {
  const medal = medalFor(id, score), had = medalOf(save, id), fresh = Math.max(0, medal - had);
  let earned = earn(save, coins);
  for (let k = had; k < medal; k++) earned += earn(save, MEDAL_PAY[k]);
  if (fresh) { save.minigames.medals[id] = medal; addTickets(save, fresh); }
  return { earned, medal, fresh, next: nextMedal(save, id) };
}
