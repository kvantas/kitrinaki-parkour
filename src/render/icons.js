// Small pixel icons for buttons and menus, instead of emoji that look different on every device.

import { fromRows } from './sprites.js';

const COLORS = { w: '#ffffff', y: '#ffd21f', Y: '#fff08a', o: '#a86a00', k: '#1a1423', r: '#e03a30', g: '#8a8e9c', G: '#d0d4e0', n: '#3aa84a', p: '#5a4a6a', b: '#7a4a1c', c: '#c8783c', C: '#f0b080', l: '#4a90e0' };
const ICONS = {
  coin: ['..ooo..', '.oyyyo.', 'oyYyyyo', 'oyYyoyo', 'oyyyoyo', '.oyyyo.', '..ooo..'],
  star: ['....k....', '...kyk...', '...kyk...', 'kkkyYykkk', 'kyyyYyyyk', '.kyyyyyk.', '..kyyyk..', '.kyykyyk.', '.kyk.kyk.', '.kk...kk.'],
  starOff: ['....k....', '...kpk...', '...kpk...', 'kkkpppkkk', 'kpppppppk', '.kpppppk.', '..kpppk..', '.kppkppk.', '.kpk.kpk.', '.kk...kk.'],
  lock: ['..ggg..', '.g...g.', '.g...g.', 'kkkkkkk', 'kyyyyyk', 'kyykyyk', 'kyykyyk', 'kkkkkkk'],
  cup: ['kkkkkkkkk', 'kykyyykyk', 'kykyYykyk', '.kkyYykk.', '..kyyyk..', '...kyk...', '..kkkkk..', '..kbbbk..', '..kkkkk..'],
  gear: ['...k.k...', '.kkgkgkk.', '.kgggggk.', 'kkgkkkgkk', '.ggkkkgg.', 'kkgkkkgkk', '.kgggggk.', '.kkgkgkk.', '...k.k...'],
  tyre: ['..kkkkk..', '.kggggGk.', 'kkkkkkkgk', 'kkkGGGkkk', 'kkkGkGkkk', 'kkkGGGkkk', 'kkkkkkkkk', '.kkkkkkk.', '..kkkkk..'],
  spring: ['kkkkkkk', '.kGGGk.', 'kGkkk..', '.kGGGk.', '..kkkGk', '.kGGGk.', 'kGkkk..', '.kGGGk.', 'kkkkkkk'],
  bronze: ['ll...ll', '.ll.ll.', '..ccc..', '.cCCcc.', '.cCccc.', '.ccccc.', '..ccc..'],
  silver: ['ll...ll', '.ll.ll.', '..ggg..', '.gGGGg.', '.gGGgg.', '.gGggg.', '..ggg..'],
  gold: ['rr...rr', '.rr.rr.', '..ooo..', '.oYYyo.', '.oYyyo.', '.oyyyo.', '..ooo..'],
  bolt: ['...kkk.', '..kyk..', '.kyyk..', 'kyyyyk.', '.kkyk..', '..kyk..', '..kk...'],
  wheel: ['..kkk..', '.kryyk.', 'krryynk', 'krrkynk', 'kllkggk', '.klggk.', '..kkk..'],
  check: ['......nn', '.....nn.', 'n...nn..', 'nn.nn...', '.nnn....', '..n.....'],
  erase: ['..kkkkkkk', '.kwwwwwwk', 'kwwrwrwwk', 'kwwwrwwwk', 'kwwrwrwwk', '.kwwwwwwk', '..kkkkkkk'],
  pause: ['ww..ww', 'ww..ww', 'ww..ww', 'ww..ww', 'ww..ww', 'ww..ww', 'ww..ww'],
  sound: ['...w...w.', '..ww.w..w', 'wwww..w.w', 'wwww..w.w', 'wwww..w.w', '..ww.w..w', '...w...w.'],
  mute: ['...w.....', '..ww.r.r.', 'wwww.rrr.', 'wwww..r..', 'wwww.rrr.', '..ww.r.r.', '...w.....'],
  full: ['www...www', 'w.......w', 'w.......w', '.........', 'w.......w', 'w.......w', 'www...www'],
};

const urls = {};
const cap = 4;   // px per icon pixel in the image; the page scales it without smoothing
export function icon(name) {
  if (!urls[name]) {
    const small = fromRows(ICONS[name], COLORS), cv = document.createElement('canvas'), g = cv.getContext('2d');
    cv.width = small.width * cap; cv.height = small.height * cap;
    g.imageSmoothingEnabled = false;
    g.drawImage(small, 0, 0, cv.width, cv.height);
    urls[name] = { url: cv.toDataURL(), w: small.width, h: small.height };
  }
  const { url, w, h } = urls[name];
  return `<img class="ico" alt="" src="${url}" style="width:${w / 9}em;height:${h / 9}em">`;
}

const SYMBOLS = { '●': 'coin', '★': 'star', '☆': 'starOff', '🔒': 'lock', '🏆': 'cup', '⚙': 'gear', '◎': 'tyre', '⇕': 'spring', '✔': 'check', '⌫': 'erase', '⏸': 'pause', '🔈': 'sound', '🔇': 'mute', '⛶': 'full', '🥉': 'bronze', '🥈': 'silver', '🥇': 'gold', '⚡': 'bolt', '🎡': 'wheel' };
const PATTERN = new RegExp(`<[^>]*>|${Object.keys(SYMBOLS).join('|')}`, 'gu');

// Replaces the symbols in some markup by icons, leaving tags and their attributes alone.
export const withIcons = html => html.replace(PATTERN, m => (SYMBOLS[m] ? icon(SYMBOLS[m]) : m));
