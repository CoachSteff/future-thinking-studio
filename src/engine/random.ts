/**
 * Seeded random numbers for `random` and `normal` in formulas. A draw depends only on the model's seed, the
 * variable, the call's place in its formula and the time unit, never on how often it was asked for, so the same
 * model replays the same run at any dt, after a reload, from a file or from a share link.
 */

/** Mulberry32 (Tommy Ettinger, public domain): a small 32-bit generator, uniform in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Folds one more number into a 32-bit key, with MurmurHash3's finaliser so nearby keys land far apart. */
function mix(h: number, v: number): number {
  h = Math.imul(h ^ (v >>> 0), 0xcc9e2d51);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The generator for one call in one variable's formula during one time unit. */
export const draw = (seed: number, stream: number, site: number, unit: number) => mulberry32(mix(mix(mix(mix(0x2545f491, seed), stream), site), unit));

/** A variable's id as a number, so each variable draws its own numbers (FNV-1a). */
export function streamOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** A fresh seed for "New draw". */
export function newSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

/** The seed a model without one draws with. */
export const DEFAULT_SEED = 0;
