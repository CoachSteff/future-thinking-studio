import type { SimulationResult } from './types';

export interface DominanceSegment {
  /** Loop key, or null when no loop is active. */
  key: string | null;
  from: number;
  to: number;
}

/**
 * The periods in which one loop dominates, from the solver's per-step estimate. Periods shorter than
 * `minSpan` time units are merged into the period before them, or, for the first one, into the period after
 * it, so brief flickers do not read as a shift.
 */
export function dominanceSegments(result: SimulationResult, minSpan = 1.5): DominanceSegment[] {
  const { times, dominantLoopByStep } = result;
  const raw: DominanceSegment[] = [];
  for (let i = 0; i < times.length; i++) {
    const key = dominantLoopByStep[i] ?? null;
    const last = raw.at(-1);
    if (last && last.key === key) last.to = times[i];
    else raw.push({ key, from: times[i], to: times[i] });
  }
  const merged: DominanceSegment[] = [];
  for (const seg of raw) {
    const last = merged.at(-1);
    if (last && (seg.to - seg.from < minSpan || last.key === seg.key)) last.to = seg.to;
    else merged.push({ ...seg });
  }
  if (merged.length > 1 && merged[0].to - merged[0].from < minSpan) merged[1].from = merged.shift()!.from;
  // Each period ends where the next begins, so the band has no gaps.
  for (let i = 0; i < merged.length - 1; i++) merged[i].to = merged[i + 1].from;
  return merged;
}
