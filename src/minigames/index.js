// The list of mini-games for the menu: name, best score text, lock, and how to start each.

import { LongJump } from './longjump.js';
import { GhostRace } from './ghost.js';
import { CoinRush } from './coinrush.js';
import { Stunt } from './stunt.js';
import { LavaChase } from './lava.js';
import { Bowling } from './bowling.js';
import { Daily, dailyStatus, dateSeed } from './daily.js';
import { carSpecFor, powerOf } from '../game/shop.js';
import { t } from '../core/i18n.js';

// create(save, arg) is the only place that reads the clock: seeds come from outside the rules.
// The games in MEDALS (medals.js) have medals.
const clockSeed = () => Math.floor(Date.now() / 1000) % 1e9;

export const MINIGAMES = [
  {
    id: 'lava', name: 'Ξέφυγε από τη λάβα', hint: 'Τρέξε! Η λάβα έρχεται όλο και πιο γρήγορα.',
    best: s => (s.minigames.lava.best ? t`${s.minigames.lava.best} μ` : '–'),
    create: save => new LavaChase(carSpecFor(save), clockSeed()),
  },
  {
    id: 'bowling', name: 'Μπόουλινγκ', hint: 'Το αμάξι σου είναι η μπάλα: ρίξε όλες τις κορίνες!',
    best: s => (s.minigames.bowling.best ? t`${s.minigames.bowling.best} πόντοι` : '–'),
    create: save => new Bowling(carSpecFor(save), powerOf(save, save.cars.selected)),
  },
  {
    id: 'longjump', name: 'Μακροβούτι', hint: 'Τρία άλματα: κάθε τούμπα δίνει +15 μ!',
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
    id: 'coinrush', name: 'Κυνήγι νομισμάτων', hint: 'Συνεχόμενα νομίσματα αξίζουν ως 5 φορές πάνω!',
    best: s => (s.minigames.coinrush.best ? t`${s.minigames.coinrush.best} πόντοι` : '–'),
    create: save => new CoinRush(carSpecFor(save), clockSeed(), powerOf(save, save.cars.selected)),
  },
  {
    id: 'stunt', name: 'Ακροβατικά', hint: 'Κόλπα στη σειρά πολλαπλασιάζουν τους πόντους!',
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
