// Versioned save in localStorage. Pure: the storage is injected (anything with getItem/setItem),
// and nothing here ever throws because of a missing, full or corrupt storage.

export const KEY = 'kitrinaki.save';
export const BACKUP_KEY = 'kitrinaki.save.bak';
const OLD_AUDIO_KEY = 'kitrinaki.audio'; // settings from before the save existed
export const VERSION = 5;

// MIGRATIONS[v](data) turns a version-v save into version v+1.
export const MIGRATIONS = {
  0: data => data, // v0 = unversioned; the shape is the same, validation fills the rest
  1: data => ({ ...data, minigames: defaultMinigames() }), // v2 adds the mini-games
  2: data => ({ ...data, meta: defaultMeta() }),                      // v3 adds login streak and achievements
  3: data => ({ ...data, codeUnlock: null }),                         // v4 adds level codes
  4: data => ({ ...data, minigames: { ...data.minigames, ghosts: {} } }), // v5: every car drives differently, so old ghosts would crash
};

export const MAX_GHOSTS = 60;

export const defaultMinigames = () => ({
  longjump: { best: 0 },
  lava: { best: 0 },
  bowling: { best: 0 },
  medals: {}, // mini-game id → 1 bronze, 2 silver, 3 gold (minigames/medals.js)
  ghosts: {}, // levelId → { time, car, up: { engine, … }, inputs: [[step, gas, brake], …], track: its mark, see ghost.js }
  coinrush: { best: 0, bestCoins: 0, bestDistance: 0 },
  stunt: { best: 0 },
  daily: { lastDone: 0 }, // date seed (YYYYMMDD) of the last completed challenge
});

export const defaultMeta = () => ({
  login: { last: 0, streak: 0, best: 0 }, // last = date seed (YYYYMMDD) of the last claimed daily gift
  achievements: [],                        // ids of the achievements already paid
  wheel: { last: 0, tickets: 0 },          // date seed of the last free spin; spins won (game/wheel.js)
  missions: { next: 0, active: [] },       // game/missions.js
});

export function defaultSave() {
  return {
    version: VERSION,
    coins: 0,
    levels: {},
    cars: { owned: ['kitrinaki'], selected: 'kitrinaki' },
    upgrades: {},
    settings: { muted: false, master: 0.8, music: 0.6, sfx: 0.9, lang: 'en' },
    stats: { runs: 0, finishes: 0, explosions: 0, flips: 0, coinsEarned: 0, distance: 0, perfects: 0, bestFlip: 0, frontFlips: 0, dailies: 0, minis: 0, spins: 0, newStars: 0 },
    minigames: defaultMinigames(),
    meta: defaultMeta(),
    codeUnlock: null, // id of the furthest level opened with a code (it and every level before it are open)
  };
}

export function defaultStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const num = (v, def, min = 0, max = Infinity) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
const int = (v, def, max = Infinity) => Math.floor(num(v, def, 0, max));

// Runs the migration chain up to `target`; null if the data is from the future or a step is missing.
export function migrate(data, migrations = MIGRATIONS, target = VERSION) {
  let v = Number.isInteger(data.version) ? data.version : 0;
  if (v > target) return null;
  while (v < target) {
    if (!migrations[v]) return null;
    data = { ...migrations[v](data), version: ++v };
  }
  return data;
}

const isInput = c => Array.isArray(c) && c.length === 3 && Number.isInteger(c[0]) && c[0] >= 0 && (c[1] === 0 || c[1] === 1) && (c[2] === 0 || c[2] === 1);

function normalizeGhost(g) {
  if (!isObj(g) || !(g.time > 0) || typeof g.car !== 'string' || !isObj(g.up) || !Array.isArray(g.inputs) || !g.inputs.every(isInput)) return null;
  const up = {};
  for (const [k, v] of Object.entries(g.up)) up[k] = int(v, 0, 5);
  return { time: g.time, car: g.car, up, inputs: g.inputs.map(([s, a, b]) => [s, a, b]), ...(g.track > 0 && { track: g.track }) };
}

function normalizeMinigames(raw) {
  const d = defaultMinigames();
  const m = isObj(raw) ? raw : {};
  const sub = k => (isObj(m[k]) ? m[k] : {});
  d.longjump.best = num(sub('longjump').best, 0);
  d.lava.best = int(sub('lava').best, 0);
  d.bowling.best = int(sub('bowling').best, 0);
  for (const [id, n] of Object.entries(sub('medals'))) if (Number.isInteger(n) && n > 0) d.medals[id] = Math.min(3, n);
  d.coinrush.best = int(sub('coinrush').best, 0);
  d.coinrush.bestCoins = int(sub('coinrush').bestCoins, 0);
  d.coinrush.bestDistance = num(sub('coinrush').bestDistance, 0);
  d.stunt.best = int(sub('stunt').best, 0);
  d.daily.lastDone = int(sub('daily').lastDone, 0);
  for (const [id, g] of Object.entries(sub('ghosts')).slice(0, MAX_GHOSTS)) {
    const ghost = normalizeGhost(g);
    if (ghost) d.ghosts[id] = ghost;
  }
  return d;
}

function normalizeMeta(raw) {
  const d = defaultMeta(), m = isObj(raw) ? raw : {}, l = isObj(m.login) ? m.login : {};
  d.login = { last: int(l.last, 0), streak: int(l.streak, 0), best: int(l.best, 0) };
  d.login.best = Math.max(d.login.best, d.login.streak);
  if (Array.isArray(m.achievements)) d.achievements = [...new Set(m.achievements.filter(a => typeof a === 'string'))];
  const w = isObj(m.wheel) ? m.wheel : {}, ms = isObj(m.missions) ? m.missions : {};
  d.wheel = { last: int(w.last, 0), tickets: int(w.tickets, 0) };
  if (Array.isArray(ms.active)) d.missions = { next: int(ms.next, 0), active: ms.active.filter(a => isObj(a) && Number.isInteger(a.i) && a.i >= 0 && Number.isFinite(a.from)).slice(0, 3).map(({ i, from }) => ({ i, from })) };
  return d;
}

// Fills in defaults for anything missing or invalid.
export function normalize(raw) {
  const d = defaultSave();
  if (!isObj(raw)) return d;
  d.coins = int(raw.coins, 0);

  for (const [id, l] of Object.entries(isObj(raw.levels) ? raw.levels : {})) {
    if (!isObj(l)) continue;
    d.levels[id] = {
      stars: int(l.stars, 0, 3),
      bestTime: Number.isFinite(l.bestTime) && l.bestTime > 0 ? l.bestTime : null,
      bestCoins: int(l.bestCoins, 0),
    };
  }

  const owned = isObj(raw.cars) && Array.isArray(raw.cars.owned) ? raw.cars.owned.filter(c => typeof c === 'string') : [];
  d.cars.owned = [...new Set(['kitrinaki', ...owned])];
  if (isObj(raw.cars) && d.cars.owned.includes(raw.cars.selected)) d.cars.selected = raw.cars.selected;

  for (const [k, v] of Object.entries(isObj(raw.upgrades) ? raw.upgrades : {})) {
    if (Number.isFinite(v) && v >= 0) d.upgrades[k] = Math.floor(v);
  }

  const s = isObj(raw.settings) ? raw.settings : {};
  d.settings = {
    muted: typeof s.muted === 'boolean' ? s.muted : d.settings.muted,
    master: num(s.master, d.settings.master, 0, 1),
    music: num(s.music, d.settings.music, 0, 1),
    sfx: num(s.sfx, d.settings.sfx, 0, 1),
    lang: s.lang === 'el' ? 'el' : d.settings.lang,
  };

  const st = isObj(raw.stats) ? raw.stats : {};
  for (const k of Object.keys(d.stats)) d.stats[k] = num(st[k], 0);
  d.minigames = normalizeMinigames(raw.minigames);
  d.meta = normalizeMeta(raw.meta);
  d.codeUnlock = typeof raw.codeUnlock === 'string' ? raw.codeUnlock : null;
  return d;
}

function read(storage, key) {
  try { return storage?.getItem(key) ?? null; } catch { return null; }
}

function write(storage, key, text) {
  try { storage.setItem(key, text); return true; } catch { return false; }
}

export function load(storage = defaultStorage()) {
  const text = read(storage, KEY);
  if (text === null) {
    // First run: carry over the audio settings saved before this file existed.
    const d = defaultSave();
    try {
      const old = JSON.parse(read(storage, OLD_AUDIO_KEY));
      if (isObj(old)) d.settings = normalize({ settings: old }).settings;
    } catch { /* none or unreadable */ }
    return d;
  }
  let raw;
  try { raw = JSON.parse(text); } catch { raw = null; }
  const migrated = isObj(raw) ? migrate(raw) : null;
  if (!migrated) {
    write(storage, BACKUP_KEY, text); // keep what we could not read
    return defaultSave();
  }
  return normalize(migrated);
}

export function save(data, storage = defaultStorage()) {
  return storage ? write(storage, KEY, JSON.stringify(data)) : false;
}

// Wipes progress but keeps the settings (same object: the audio holds a reference to it).
export function resetSave(data) {
  const settings = data.settings;
  Object.assign(data, defaultSave());
  data.settings = settings;
}
