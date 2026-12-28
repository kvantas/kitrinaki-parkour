// Daily challenge: a generated level seeded by the local date (the same for everybody on the
// same day), with a goal picked from the seed. Unlimited attempts; the goal pays once per day (coins and a spin of the wheel).

import { MiniGame } from './base.js';
import { generateTrack } from '../game/generator.js';
import { mulberry32, pick } from '../core/rng.js';
import { earn } from '../game/progress.js';
import { addTickets } from '../game/wheel.js';
import { t } from '../core/i18n.js';

export const DAILY_REWARD = 100;

export const dateSeed = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

// Milliseconds until the next local midnight.
export const msUntilTomorrow = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now;

export function countdownText(now = new Date()) {
  const min = Math.ceil(msUntilTomorrow(now) / 60000);
  return t`${Math.floor(min / 60)}ω ${min % 60}λ`;
}

const GOALS = {
  time: { make: rng => pick(rng, [80, 90, 100]), text: v => t`Τερμάτισε σε κάτω από ${v} δευτ.`, met: (r, v) => r.time < v },
  coins: { make: (rng, track) => 5 * Math.round(0.25 * track.coins.reduce((n, c) => n + (c.row?.count ?? 1), 0) / 5), text: v => t`Μάζεψε ${v} νομίσματα`, met: (r, v) => r.collected >= v },
  bonus: { make: () => 20, text: v => t`Κέρδισε ${v} μπόνους από ακροβατικά`, met: (r, v) => r.bonus >= v },
};

export function dailyChallenge(seed) {
  const track = generateTrack(seed, 'challenge');
  const rng = mulberry32(seed + 1); // a separate stream: the track does not change if goals do
  const type = pick(rng, Object.keys(GOALS));
  const value = GOALS[type].make(rng, track);
  return { track, goal: { type, value, text: GOALS[type].text(value) } };
}

export const goalMet = (goal, result) => result.finished && GOALS[goal.type].met(result, goal.value);

// Text for the mini-games list.
export function dailyStatus(save, now = new Date()) {
  const seed = dateSeed(now), { goal } = dailyChallenge(seed);
  return save.minigames.daily.lastDone === seed ? { done: true, text: t`✔ Έγινε! Νέα σε ${countdownText(now)}` } : { done: false, text: goal.text };
}

export class Daily extends MiniGame {
  constructor(spec, seed) {
    const { track, goal } = dailyChallenge(seed);
    super('daily', track, spec);
    this.seed = seed;
    this.goal = goal;
  }

  get done() { return this.run.state === 'lost' || this.run.resultsReady; }

  get hud() {
    const r = this.run.result;
    return { time: this.run.time, info: `${this.goal.text} (● ${r.collected})`, big: '' };
  }

  finish(save, now = new Date()) {
    const r = this.run.result, daily = save.minigames.daily;
    if (!r.finished) return { title: t('Έχασες!'), lines: [this.goal.text], earned: 0, record: false };
    if (!goalMet(this.goal, r)) return { title: t('Σχεδόν!'), lines: [this.goal.text, t('Δοκίμασε ξανά!')], earned: 0, record: false };
    const first = daily.lastDone !== this.seed;
    daily.lastDone = this.seed;
    if (first) addTickets(save, 1);
    const lines = [this.goal.text, t(first ? 'Στόχος επιτεύχθηκε! +1 γύρος στον τροχό' : 'Το έπαιρνες ήδη σήμερα.'), t`Νέα πρόκληση σε ${countdownText(now)}`];
    return { title: t('Τερμάτισες!'), lines, earned: first ? earn(save, DAILY_REWARD) : 0, record: false };
  }
}
