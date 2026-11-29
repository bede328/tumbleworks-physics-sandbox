// TumbleWorks — seeded random numbers.
//
// Every preset scene and every decorative detail (cloud drift, confetti
// burst, block tint) draws from one small deterministic generator, so a
// screenshot taken with ?shot=<name>&seed=<n> renders the same frame
// every time. Mulberry32: tiny, fast, good enough for a toy sandbox.

/** Make a deterministic random-number generator from an integer seed. */
export function makeSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick an integer in [min, max) from a seeded generator. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min));
}

/** Pick one element of an array from a seeded generator. */
export function randomPick(random, items) {
  return items[Math.floor(random() * items.length)];
}
