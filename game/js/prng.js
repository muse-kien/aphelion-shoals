// Seeded randomness for Aphelion Shoals. Every random choice in the game flows through
// Mulberry32, so a sector, a surface and a screenshot are pure functions of ?seed=N.
// There is no unseeded randomness or wall clock anywhere in the game logic.
export function createPrng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Parse ?seed=N, ?shot=cover|surface|refit|abyssal, ?demo= alias and ?freeze=1. */
export function parseQuery(search) {
  const params = new URLSearchParams(search);
  const rawSeed = Number.parseInt(params.get('seed') ?? '', 10);
  const seed = Number.isInteger(rawSeed) && rawSeed > 0 ? rawSeed : 42;
  const shot = params.get('shot') ?? params.get('demo') ?? '';
  const freeze = params.get('freeze') === '1';
  return { seed, shot, freeze };
}

/** Float in [min, max). */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Integer in [min, max] inclusive. */
export function rangeInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** One element of `list`, by the rng. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** Deterministic shuffle: returns a new array. */
export function shuffle(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
