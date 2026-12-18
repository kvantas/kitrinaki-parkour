import { WORLD1 } from './world1.js';
import { WORLD2 } from './world2.js';
import { WORLD3 } from './world3.js';
import { WORLD4 } from './world4.js';
import { WORLD5 } from './world5.js';
import { WORLD6 } from './world6.js';
import { TEST_LEVELS } from './test.js';

export const LEVEL_LIST = [...WORLD1, ...WORLD2, ...WORLD3, ...WORLD4, ...WORLD5, ...WORLD6];
// Test levels are reachable with ?level=<id> but are not in the menus.
export const LEVELS = Object.fromEntries([...LEVEL_LIST, ...TEST_LEVELS].map(l => [l.id, l]));

export function nextLevelId(id) {
  const i = LEVEL_LIST.findIndex(l => l.id === id);
  return LEVEL_LIST[i + 1]?.id ?? null;
}
