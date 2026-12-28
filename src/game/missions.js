// Missions: three small goals at any time, counted from the stats of the save. A finished one pays coins and a
// spin of the wheel and makes room for the next in the list; every round through the list asks for more.

import { earn } from './progress.js';
import { addTickets } from './wheel.js';
import { t } from '../core/i18n.js';

const ACTIVE = 3, PAY = 25;

// stat: a counter of save.stats · n: how much of it in the first round · unit: what one step of the text shows
export const MISSIONS = [
  { id: 'finish', stat: 'finishes', n: 3, text: n => t`Τερμάτισε ${n} πίστες` },
  { id: 'flips', stat: 'flips', n: 5, text: n => t`Κάνε ${n} τούμπες` },
  { id: 'minis', stat: 'minis', n: 2, text: n => t`Παίξε ${n} μίνι παιχνίδια` },
  { id: 'perfect', stat: 'perfects', n: 4, text: n => t`Κάνε ${n} τέλειες προσγειώσεις` },
  { id: 'drive', stat: 'distance', n: 3000, unit: 1000, text: n => t`Οδήγησε ${n} χλμ` },
  { id: 'front', stat: 'frontFlips', n: 2, text: n => t`Κάνε ${n} μπροστινές τούμπες` },
  { id: 'coins', stat: 'coinsEarned', n: 300, text: n => t`Κέρδισε ${n} νομίσματα` },
  { id: 'stars', stat: 'newStars', n: 5, text: n => t`Κέρδισε ${n} καινούρια αστέρια` },
];

const goalOf = m => MISSIONS[m.i % MISSIONS.length].n * (1 + Math.floor(m.i / MISSIONS.length) * 0.5);

// Fills the free places. save.meta.missions = { next, active: [{ i: number in the endless list, from: stat then }] }
function refill(save) {
  const ms = save.meta.missions;
  while (ms.active.length < ACTIVE) {
    const i = ms.next++;
    ms.active.push({ i, from: save.stats[MISSIONS[i % MISSIONS.length].stat] });
  }
}

// The active ones, for the screen → [{ text, have, goal }].
export function missionList(save) {
  refill(save);
  return save.meta.missions.active.map(m => {
    const { stat, unit = 1, text } = MISSIONS[m.i % MISSIONS.length], goal = goalOf(m);
    return { text: text(Math.round(goal / unit * 10) / 10), have: Math.min(goal, Math.max(0, save.stats[stat] - m.from)), goal };
  });
}

// Pays every finished mission → [{ text, reward }].
export function checkMissions(save) {
  const list = missionList(save), { active } = save.meta.missions;
  const done = list.filter(m => m.have >= m.goal);
  save.meta.missions.active = active.filter((_, k) => list[k].have < list[k].goal);
  for (const _ of done) { earn(save, PAY); addTickets(save, 1); }
  refill(save);
  return done.map(m => ({ text: m.text, reward: PAY }));
}
