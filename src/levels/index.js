import { WORLD1 } from './world1.js';
import { TEST_LEVELS } from './test.js';

export const LEVEL_LIST = [...WORLD1];
// Test levels are reachable with ?level=<id> but are not in the menus.
export const LEVELS = Object.fromEntries([...LEVEL_LIST, ...TEST_LEVELS].map(l => [l.id, l]));

export function nextLevelId(id) {
  const i = LEVEL_LIST.findIndex(l => l.id === id);
  return LEVEL_LIST[i + 1]?.id ?? null;
}
