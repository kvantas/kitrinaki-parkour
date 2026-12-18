// Level codes: every level has a 4-digit code, shown when the level before it is finished.
// Typing a code opens that level and every level before it, in order (save.codeUnlock), so a
// player can carry progress to another device or skip ahead. Codes never change for a level id.

import { LEVEL_LIST } from '../levels/index.js';

const SALT = 0x6b17;

// FNV-1a over the id, then a mixing step (else neighbouring ids give evenly spaced codes) → 1000..9999.
export function levelCode(id) {
  let h = 0x811c9dc5 ^ SALT;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return String(1000 + (((h ^ (h >>> 16)) >>> 0) % 9000));
}

export const codeLevel = (code, list = LEVEL_LIST) => list.find(l => levelCode(l.id) === code)?.id ?? null;

const indexOf = (id, list) => list.findIndex(l => l.id === id);

// Is the level opened by a typed code?
export const codeOpens = (save, id, list = LEVEL_LIST) =>
  !!save.codeUnlock && indexOf(id, list) >= 0 && indexOf(id, list) <= indexOf(save.codeUnlock, list);

// Applies a typed code → { ok: true, levelId, opened (levels newly reachable by code) } or { ok: false }.
export function enterCode(save, code, list = LEVEL_LIST) {
  const id = codeLevel(code, list);
  if (!id) return { ok: false };
  const before = save.codeUnlock ? indexOf(save.codeUnlock, list) : -1, i = indexOf(id, list);
  if (i > before) save.codeUnlock = id;
  return { ok: true, levelId: id, opened: Math.max(0, i - before) };
}
