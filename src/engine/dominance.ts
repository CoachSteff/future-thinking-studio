import type { SimulationResult } from './types';

export interface DominanceSegment {
  /** The first dominant loop's key, or null when no loop is active. */
  key: string | null;
  /** Every loop that dominates in this period: more than one when loops of one polarity tie. */
  keys: string[];
  from: number;
  to: number;
}

/**
 * The periods in which one loop, or a tie of loops, dominates, from the solver's per-step estimate. Periods
 * shorter than `minSpan` time units are merged into the period before them, or, for the first one, into the
 * period after it, so brief flickers do not read as a shift.
 */
export function dominanceSegments(result: SimulationResult, minSpan = 1.5): DominanceSegment[] {
  const { times, dominantLoopByStep, dominantLoopsByStep } = result;
  const top = (i: number) => (dominantLoopByStep[i] ? [dominantLoopByStep[i]!] : []);
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((k, i) => k === b[i]);
  const keysAt = times.map((_, i) => dominantLoopsByStep?.[i] ?? top(i));
  // A tie counts only when it lasts: a brief one, as where one loop overtakes another, falls back to the top loop.
  for (let i = 0, j = 0; i < times.length; i = j) {
    for (j = i + 1; j < times.length && same(keysAt[j], keysAt[i]); j++);
    if (keysAt[i].length > 1 && times[j - 1] - times[i] < minSpan) for (let k = i; k < j; k++) keysAt[k] = top(k);
  }
  const raw: DominanceSegment[] = [];
  for (let i = 0; i < times.length; i++) {
    const keys = keysAt[i];
    const last = raw.at(-1);
    if (last && same(last.keys, keys)) last.to = times[i];
    else raw.push({ key: keys[0] ?? null, keys, from: times[i], to: times[i] });
  }
  const merged: DominanceSegment[] = [];
  for (const seg of raw) {
    const last = merged.at(-1);
    if (last && (seg.to - seg.from < minSpan || same(last.keys, seg.keys))) last.to = seg.to;
    else merged.push({ ...seg });
  }
  if (merged.length > 1 && merged[0].to - merged[0].from < minSpan) merged[1].from = merged.shift()!.from;
  // Each period ends where the next begins, so the band has no gaps.
  for (let i = 0; i < merged.length - 1; i++) merged[i].to = merged[i + 1].from;
  return merged;
}
