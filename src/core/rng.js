// Small seeded random generator (mulberry32): the same seed always gives the same numbers.
// Used for generated tracks, so it must never be replaced by Math.random.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (rng, a, b) => a + rng() * (b - a);
export const pick = (rng, list) => list[Math.floor(rng() * list.length)];
