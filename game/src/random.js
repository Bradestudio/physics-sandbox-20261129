// Rubble Yard — deterministic seeded random numbers.
// The whole game (scene staging, jitter, particle bursts) draws from this one
// generator so `?seed=7` always rebuilds the exact same yard.

/**
 * mulberry32: a small, fast, well-behaved 32-bit PRNG. `seed` is any integer;
 * the same seed always yields the same stream.
 */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] inclusive, from the given rng. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Float in [min, max), from the given rng. */
export function randRange(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one element of `items` using the given rng. */
export function randPick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/**
 * Read the seed from the page URL (`?seed=7`). Falls back to 7 when the
 * parameter is missing or not a number, so plain loads are deterministic too.
 */
export function seedFromUrl(search) {
  const params = new URLSearchParams(search || '');
  const raw = Number.parseInt(params.get('seed') ?? '', 10);
  return Number.isFinite(raw) ? raw : 7;
}

/** Read the staged screenshot scene name from the page URL (`?shot=title`). */
export function shotFromUrl(search) {
  const params = new URLSearchParams(search || '');
  return params.get('shot') || '';
}
