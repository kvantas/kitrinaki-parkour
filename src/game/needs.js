// Upgrade gates (objects.js 'gate', levels/gates.js): what a level needs, and the Greek hints.
// Gates are calibrated for the Κιτρινάκι, so the requirement is always stated for it; other cars
// pass when they are fast enough (the hint says so). Pure functions over the save and run.

import { upgradeLevel } from './shop.js';
import { LEVEL_LIST } from '../levels/index.js';
import { isUnlocked } from './progress.js';
import { t } from '../core/i18n.js';

export const NEED_NAMES = { engine: 'Μηχανή', grip: 'Λάστιχα', suspension: 'Ανάρτηση' };
export const GATE_CAR = 'kitrinaki';
const SIGN_AHEAD = 45;   // m before the sign the hint appears
const SIGN_AFTER = 30;   // m after it the hint goes

// Highest level each stat needs in a level: { engine?: n }.
export function levelNeeds(def) {
  const out = {};
  for (const o of def.objects ?? []) if (o.type === 'gate') out[o.need] = Math.max(out[o.need] ?? 0, o.level);
  return out;
}

export const needText = needs => Object.entries(needs).map(([k, v]) => `${t(NEED_NAMES[k])} ${v}`).join(', ');

// Needs the Κιτρινάκι does not meet yet: [{ stat, level, have }].
export const missingNeeds = (save, def) => Object.entries(levelNeeds(def))
  .map(([stat, level]) => ({ stat, level, have: upgradeLevel(save, GATE_CAR, stat) }))
  .filter(n => n.have < n.level);

// The first unlocked, unfinished level whose gates the Κιτρινάκι cannot pass yet → { level, stat, need, have } or null.
export function blockingNeed(save, list = LEVEL_LIST) {
  for (const l of list) {
    if (save.levels[l.id]?.stars || !isUnlocked(save, l.id, list)) continue;
    const m = missingNeeds(save, l)[0];
    if (m) return { levelId: l.id, stat: m.stat, need: m.level, have: m.have };
  }
  return null;
}

// Tip line while driving towards a gate sign ('' when none is near).
const WHAT = { jump: 'Μεγάλο άλμα', climb: 'Μεγάλη ανηφόρα', drop: 'Μεγάλος γκρεμός' };
export function gateTip(run, save, carId) {
  const x = run.car.chassis.x;
  const gate = run.objects.find(o => o.def.type === 'gate' && x > o.def.x - SIGN_AHEAD && x < o.def.x + SIGN_AFTER);
  if (!gate) return '';
  const { need, level, kind = 'jump' } = gate.def, name = t(NEED_NAMES[need]), what = t(WHAT[kind]);
  const car = t(kind === 'jump' ? 'γρήγορο αμάξι' : kind === 'drop' ? 'αμάξι με γερή ανάρτηση' : need === 'grip' ? 'αμάξι που πιάνει στα γλιστερά' : 'δυνατό αμάξι');
  if (carId !== GATE_CAR) return t`${what}: θέλει ${car} (Κιτρινάκι με ${name} ${level})`;
  const have = upgradeLevel(save, GATE_CAR, need);
  const go = t({ jump: 'Γκάζι μέχρι τέρμα', climb: 'Γκάζι από την αρχή και χωρίς σούζα', drop: 'Κράτα το αμάξι ίσιο στον αέρα' }[kind]);
  return have >= level ? t`${what}! ${go} (${name} ${level} ✔)` : t`${what}: θέλει ${name} ${level} — έχεις ${have}`;
}

// Line for the «Έχασες!» panel after failing at a gate → { text, garage } (garage: an upgrade is missing).
export function gateAdvice(fail, save, carId) {
  if (!fail) return null;
  const name = t(NEED_NAMES[fail.need]), have = upgradeLevel(save, GATE_CAR, fail.need), kind = fail.kind ?? 'jump';
  const miss = t({ jump: 'Δεν έφτασες!', climb: 'Δεν ανέβηκες!', drop: 'Πολύ σκληρή προσγείωση!' }[kind]);
  if (carId !== GATE_CAR) return { text: t`${miss} Δοκίμασε το Κιτρινάκι με ${name} ${fail.level} ή άλλο αμάξι.`, garage: true };
  if (have < fail.level) return { text: t`${miss} Θέλει ${name} ${fail.level} (έχεις ${have}). Αναβάθμισε στο γκαράζ.`, garage: true };
  const how = {
    jump: 'Κράτα γκάζι μέχρι τέρμα σε όλη τη φόρα πριν το άλμα!',
    climb: 'Πάτα γκάζι από την αρχή της ανηφόρας και άφησέ το λίγο αν σηκώνεται η μύτη!',
    drop: 'Κράτα το αμάξι ίσιο στον αέρα και προσγειώσου στις ρόδες!',
  };
  return { text: t(how[kind]), garage: false };
}

// «Έχασες!» line for a run lost to a hard landing outside any gate, or to a bridge that gave way.
export const landingAdvice = cause => ({
  landing: { text: t('Πολύ σκληρή προσγείωση! Με καλύτερη Ανάρτηση αντέχεις μεγαλύτερες πτώσεις.'), garage: true },
  rope: { text: t('Έσπασαν τα σκοινιά! Μπες πιο αργά, ή βάλε καλύτερη Ανάρτηση.'), garage: true },
  bridge: { text: t('Σε πρόλαβε η γέφυρα! Πάρε φόρα, ή βάλε καλύτερη Μηχανή.'), garage: true },
}[cause] ?? null);

// Why a run was lost, for landingAdvice: the car's own cause, or the kind of bridge it fell from.
export function lossCause(run) {
  const { x } = run.car.chassis;
  if (run.car.cause !== 'fall') return run.car.cause;
  const over = o => x > o.def.x - 3 && x < o.def.x + o.def.len + 3;
  return run.objects.some(o => o.broken && over(o)) ? 'rope' : run.objects.some(o => o.def.type === 'bridge' && o.first >= 0 && over(o)) ? 'bridge' : 'fall';
}

// Hints for the contraptions that need a different driving style, while a level is new to the player.
const TIPS = {
  piston: 'Κόκκινο κουμπί: πέρνα από πάνω του αργά και θα σε πετάξει ψηλά!',
  drawbridge: 'Πάτα τον διακόπτη και φρέναρε: η γέφυρα βγαίνει αργά!',
  rope: 'Κρεμαστή γέφυρα: κόψε! Αν σκάσεις δυνατά πάνω της, σπάει.',
  bridge: 'Ξύλινη γέφυρα: γκρεμίζεται πίσω σου. Πέρνα με φόρα!',
  hold: 'Μείνε πάνω στην πλάκα να κατέβει η γέφυρα και μετά τρέξε!',
  spring: 'Ελατήριο: σε πετάει πάνω από το εμπόδιο!',
  elevator: 'Ασανσέρ: σταμάτα πάνω του και περίμενε να ανέβει.',
};
export function contraptionTip(run) {
  const x = run.car.chassis.x;
  const o = run.objects.find(k => TIPS[k.def.type] && x > (k.def.button ?? k.def.x) - 35 && x < k.def.x + 2);
  return o ? t(TIPS[o.def.type]) : '';
}
