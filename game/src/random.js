// A small seeded random number generator (mulberry32). The world draws every
// random choice from one of these, so a match — and every staged screenshot
// scene — is the same each time it is run from the same seed.

export function makeRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random float in [min, max) from a makeRandom stream. */
export function range(next, min, max) {
  return min + next() * (max - min);
}

/** A random integer in [min, max] from a makeRandom stream. */
export function rangeInt(next, min, max) {
  return min + Math.floor(next() * (max - min + 1));
}
