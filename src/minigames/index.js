// The list of mini-games for the menu: name, best score text, lock, and how to start each.

import { LongJump } from './longjump.js';
import { GhostRace } from './ghost.js';
import { CoinRush } from './coinrush.js';
import { Stunt } from './stunt.js';
import { Daily, dailyStatus, dateSeed } from './daily.js';
import { carSpecFor } from '../game/shop.js';
import { t } from '../core/i18n.js';

// create(save, arg) is the only place that reads the clock: seeds come from outside the rules.
export const MINIGAMES = [
  {
    id: 'longjump', name: 'Μακροβούτι', hint: 'Πήδα όσο πιο μακριά μπορείς!',
    best: s => (s.minigames.longjump.best ? t`${s.minigames.longjump.best.toFixed(1)} μ` : '–'),
    create: save => new LongJump(carSpecFor(save)),
  },
  {
    id: 'ghost', name: 'Κόντρα με φάντασμα', hint: 'Νίκα τον εαυτό σου σε μια πίστα!',
    best: s => { const n = Object.keys(s.minigames.ghosts).length; return n === 1 ? t`${n} φάντασμα` : t`${n} φαντάσματα`; },
    locked: s => (Object.keys(s.minigames.ghosts).length ? null : t('Τερμάτισε μια πίστα πρώτα')),
    create: (save, levelId) => new GhostRace(carSpecFor(save), save, levelId),
  },
  {
    id: 'coinrush', name: 'Κυνήγι νομισμάτων', hint: 'Μάζεψε νομίσματα και βενζίνη!',
    best: s => (s.minigames.coinrush.bestCoins ? `● ${s.minigames.coinrush.bestCoins}` : '–'),
    create: save => new CoinRush(carSpecFor(save), Math.floor(Date.now() / 1000) % 1e9),
  },
  {
    id: 'stunt', name: 'Ακροβατικά', hint: '60 δευτερόλεπτα τούμπες και πτήσεις!',
    best: s => (s.minigames.stunt.best ? t`${s.minigames.stunt.best} πόντοι` : '–'),
    create: save => new Stunt(carSpecFor(save)),
  },
  {
    id: 'daily', name: 'Πρόκληση της ημέρας', hint: 'Μια νέα πίστα κάθε μέρα!',
    best: s => dailyStatus(s).text,
    create: save => new Daily(carSpecFor(save), dateSeed()),
  },
];

export const MINIGAME = Object.fromEntries(MINIGAMES.map(m => [m.id, m]));
