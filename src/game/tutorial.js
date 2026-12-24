// First-level hints: pure logic. update(s) takes the car's state and returns the id of the hint to
// show (or null). Each hint shows once, for HINT_TIME seconds of run time or until it is done.
//   s = { time, x, speed (m/s), airborne, airTime, tilt (cos of the chassis angle), coins }

import { t } from '../core/i18n.js';

export const HINT_TIME = 4;
export const HINT_LEVEL = '1-1';

// [keyboard text, touch text]. In the air gas rotates the nose up (leaning back), brake nose down.
export const HINTS = {
  gas: ['Κράτα → για γκάζι', 'Πάτα το δεξί πεντάλ για γκάζι'],
  brake: ['← για φρένο και όπισθεν', 'Το αριστερό πεντάλ φρενάρει και κάνει όπισθεν'],
  air: ['Στον αέρα: γκάζι = γέρνεις πίσω, φρένο = γέρνεις μπροστά', 'Στον αέρα: δεξί πεντάλ = γέρνεις πίσω, αριστερό = μπροστά'],
  coin: ['Μάζεψε νομίσματα για αναβαθμίσεις', 'Μάζεψε νομίσματα για αναβαθμίσεις'],
  flip: ['Μην προσγειωθείς ανάποδα — θα σκάσει!', 'Μην προσγειωθείς ανάποδα — θα σκάσει!'],
};

const START_X = 10;      // the car spawns ~4 m in: gas hint until it has driven off
const BRAKE_X = 66;      // first hill (50–80 m) is crossed; its far side is the first downhill

const WHEN = {   // trigger per hint, in priority order
  gas: s => s.x < START_X && s.speed < 2,
  coin: s => s.coins > 0,
  brake: s => s.x >= BRAKE_X,
  air: s => s.airborne && s.airTime > 0.25,
  flip: s => s.airborne && s.tilt < 0.3,
};
const DONE = { gas: s => s.speed >= 2 || s.x >= START_X };   // other hints just time out

export const hintText = (id, touch) => t(HINTS[id][touch ? 1 : 0]);

export class Tutorial {
  constructor() { this.shown = new Set(); this.cur = null; this.since = 0; }

  update(s) {
    if (this.cur && (s.time - this.since > HINT_TIME || DONE[this.cur]?.(s))) this.cur = null;
    if (!this.cur) {
      for (const id in WHEN) {
        if (this.shown.has(id) || !WHEN[id](s)) continue;
        this.shown.add(id);
        this.cur = id;
        this.since = s.time;
        break;
      }
    }
    return this.cur;
  }
}

// Hints only on 1-1, until it has been finished once.
export const wantsTutorial = (levelId, save) => levelId === HINT_LEVEL && !save.levels[HINT_LEVEL]?.stars;
