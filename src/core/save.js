// Versioned save in localStorage. Pure: the storage is injected (anything with getItem/setItem),
// and nothing here ever throws because of a missing, full or corrupt storage.

export const KEY = 'kitrinaki.save';
export const BACKUP_KEY = 'kitrinaki.save.bak';
const OLD_AUDIO_KEY = 'kitrinaki.audio'; // settings from before the save existed
export const VERSION = 1;

// MIGRATIONS[v](data) turns a version-v save into version v+1.
export const MIGRATIONS = {
  0: data => data, // v0 = unversioned; the shape is the same, validation fills the rest
};

export function defaultSave() {
  return {
    version: VERSION,
    coins: 0,
    levels: {},
    cars: { owned: ['kitrinaki'], selected: 'kitrinaki' },
    upgrades: {},
    settings: { muted: false, master: 0.8, music: 0.6, sfx: 0.9 },
    stats: { runs: 0, finishes: 0, explosions: 0, flips: 0, coinsEarned: 0, distance: 0 },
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
  };

  const st = isObj(raw.stats) ? raw.stats : {};
  for (const k of Object.keys(d.stats)) d.stats[k] = num(st[k], 0);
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

// Wipes progress but keeps the sound settings (same object: the audio holds a reference to it).
export function resetSave(data) {
  const settings = data.settings;
  Object.assign(data, defaultSave());
  data.settings = settings;
}
