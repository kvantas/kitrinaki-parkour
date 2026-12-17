import { WORLD1 } from './world1.js';

export const LEVEL_LIST = [...WORLD1];
export const LEVELS = Object.fromEntries(LEVEL_LIST.map(l => [l.id, l]));

export function nextLevelId(id) {
  const i = LEVEL_LIST.findIndex(l => l.id === id);
  return LEVEL_LIST[i + 1]?.id ?? null;
}
