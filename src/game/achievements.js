// Achievement data: { id, name, desc, reward, goal, value(save) → number }. Done when value >= goal,
// and value/goal also drives the progress bar. Pure; the paying lives in meta.js.

import { CAR_LIST } from '../cars/specs.js';
import { UPGRADES, MAX_LEVEL } from '../cars/upgrades.js';
import { WORLDS, worldLevels } from './progress.js';
import { LEVEL_LIST } from '../levels/index.js';

const stat = k => s => s.stats[k] ?? 0;
const stars = s => Object.values(s.levels).reduce((n, l) => n + l.stars, 0);
const finishedIn = world => s => worldLevels(world).filter(l => (s.levels[l.id]?.stars ?? 0) >= 1).length;
const maxedCar = s => Math.max(...s.cars.owned.map(id => UPGRADES.reduce((n, u) => n + (s.upgrades[`${id}.${u.id}`] ?? 0), 0)));
const a = (id, name, desc, reward, goal, value) => ({ id, name, desc, reward, goal, value });

const WORLD_REWARDS = [30, 35, 40, 50, 60, 80];
const WORLD_NAMES = ['Ξεναγός της Εξοχής', 'Βασιλιάς της Ερήμου', 'Χιονάνθρωπος', 'Κυρίαρχος της Πόλης', 'Αστροναύτης', 'Αφέντης του Ηφαιστείου'];

export const ACHIEVEMENTS = [
  a('finish1', 'Πρώτη φορά', 'Τερμάτισε μια πίστα', 20, 1, stat('finishes')),
  a('finish10', 'Στον δρόμο', 'Τερμάτισε 10 πίστες', 30, 10, stat('finishes')),
  a('finish48', 'Τα κατάφερες όλα', 'Τερμάτισε 48 πίστες', 100, 48, stat('finishes')),
  a('stars24', 'Αστεράκια', 'Μάζεψε 24 αστέρια', 30, 24, stars),
  a('stars72', 'Έναστρος ουρανός', 'Μάζεψε 72 αστέρια', 60, 72, stars),
  a('stars144', 'Γαλαξίας', 'Μάζεψε και τα 144 αστέρια', 150, 144, stars),
  ...WORLDS.map((w, i) => a(`world${w.id}`, WORLD_NAMES[i], `Τερμάτισε όλες τις πίστες: ${w.name}`, WORLD_REWARDS[i], worldLevels(w.id).length || LEVEL_LIST.length, finishedIn(w.id))),
  a('flips10', 'Κουνιστή', 'Κάνε 10 τούμπες', 20, 10, stat('flips')),
  a('flips100', 'Ακροβάτης', 'Κάνε 100 τούμπες', 40, 100, stat('flips')),
  a('double', 'Διπλή τούμπα', 'Δύο τούμπες σε ένα άλμα', 25, 2, stat('bestFlip')),
  a('triple', 'Τριπλή τούμπα!', 'Τρεις τούμπες σε ένα άλμα', 60, 3, stat('bestFlip')),
  a('perfect25', 'Σαν πούπουλο', 'Κάνε 25 τέλειες προσγειώσεις', 30, 25, stat('perfects')),
  a('boom10', 'Πυροτεχνήματα', 'Ανατινάξου 10 φορές', 20, 10, stat('explosions')),
  a('boom100', 'Μπαμ και κάτω', 'Ανατινάξου 100 φορές', 40, 100, stat('explosions')),
  a('km10', 'Ταξιδιάρης', 'Οδήγησε 10 χλμ', 25, 10000, stat('distance')),
  a('km100', 'Φαρδιά πλατιά', 'Οδήγησε 100 χλμ', 80, 100000, stat('distance')),
  a('coins1000', 'Παραδάκι', 'Κέρδισε 1.000 νομίσματα', 20, 1000, stat('coinsEarned')),
  a('coins10000', 'Χρυσοθήρας', 'Κέρδισε 10.000 νομίσματα', 80, 10000, stat('coinsEarned')),
  a('cars3', 'Συλλέκτης', 'Απόκτησε 3 αμαξάκια', 40, 3, s => s.cars.owned.length),
  a('carsAll', 'Ολόκληρο γκαράζ', `Απόκτησε και τα ${CAR_LIST.length} αμαξάκια`, 120, CAR_LIST.length, s => s.cars.owned.length),
  a('maxed', 'Τέρμα τα γκάζια', 'Βελτίωσε ένα αμαξάκι στο μάξιμουμ', 80, UPGRADES.length * MAX_LEVEL, maxedCar),
  a('streak7', 'Πιστός πελάτης', 'Μπες 7 μέρες στη σειρά', 40, 7, s => s.meta.login.best),
  a('daily5', 'Καθημερινός', 'Ολοκλήρωσε 5 προκλήσεις της ημέρας', 50, 5, stat('dailies')),
  a('jump80', 'Πετούμενο', 'Πήδα 80 μ στο Μακροβούτι', 40, 80, s => s.minigames.longjump.best),
  a('stunt1500', 'Σόουμαν', 'Βγάλε 1500 πόντους στα Ακροβατικά', 50, 1500, s => s.minigames.stunt.best),
  a('rush100', 'Κυνηγός', 'Μάζεψε 100 νομίσματα στο Κυνήγι', 40, 100, s => s.minigames.coinrush.bestCoins),
];
