import { lower, upper } from './stockflow';
import type { Factor } from './types';

/** A stretch of a run during which a variable sits at one of its limits. */
export interface HeldSpan {
  side: 'lower' | 'upper';
  /** The limit it is held at, in the variable's own unit. */
  bound: number;
  /** First and last sample index of the stretch. */
  start: number;
  end: number;
}

/** How close to a limit counts as "at" it. */
export const HELD_EPS = 0.01;
/** How many samples in a row it must stay there, so a curve that only grazes a limit is not marked. */
export const HELD_MIN = 2;
/** Closing in on a limit counts from this share of the variable's range: about a pixel in the panel's chart. */
export const HELD_NEAR = 0.01;

/** The limits the stock-flow engine clamps a variable to: its own min and max, else 0 and (for an index) 100. */
export function limitsOf(f: Factor): { lo: number; hi: number } {
  return { lo: lower(f), hi: upper(f) };
}

/**
 * The stretches where a series is held at its lower or upper bound: within `eps` of the bound for at least `min`
 * samples in a row, from the first sample that touches it. An infinite bound is never reached.
 *
 * With `near` (in the series' unit) a series that closes in on a bound counts as well, from the first sample within
 * `near`, as long as it keeps closing in until it touches the bound or the run ends. A level whose causes push it
 * past its limit creeps up to that limit and never quite reaches it within the run, yet reads as a plateau all the
 * same. A curve that comes near and turns away again is not marked.
 */
export function heldSpans(
  series: ArrayLike<number>,
  lo: number,
  hi: number,
  { eps = HELD_EPS, min = HELD_MIN, near = 0 }: { eps?: number; min?: number; near?: number } = {},
): HeldSpan[] {
  const spans: HeldSpan[] = [];
  const sideAt = (v: number): HeldSpan['side'] | null =>
    Number.isFinite(hi) && Math.abs(v - hi) <= eps ? 'upper' : Number.isFinite(lo) && Math.abs(v - lo) <= eps ? 'lower' : null;
  const n = series.length;
  let i = 0;
  while (i < n) {
    const side = sideAt(series[i]);
    if (!side) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < n && sideAt(series[j + 1]) === side) j++;
    if (j - i + 1 >= min) spans.push({ side, bound: side === 'upper' ? hi : lo, start: i, end: j });
    i = j + 1;
  }
  if (!(near > eps)) return spans;

  // Walks back from `k` while the series is within `near` of the bound and closing in on it, not before `floor`.
  const approach = (k: number, bound: number, floor: number) => {
    const dist = (x: number) => Math.abs(series[x] - bound);
    while (k - 1 >= floor && dist(k - 1) <= near && dist(k - 1) >= dist(k) - 1e-9) k--;
    return k;
  };
  for (let s = 0; s < spans.length; s++) {
    const floor = s > 0 ? spans[s - 1].end + 1 : 0;
    spans[s].start = approach(spans[s].start, spans[s].bound, floor);
  }
  // Still closing in when the run ends.
  const last = n - 1;
  const tailFloor = spans.length ? spans[spans.length - 1].end + 1 : 0;
  if (last >= tailFloor) {
    for (const [side, bound] of [['upper', hi], ['lower', lo]] as const) {
      if (!Number.isFinite(bound) || Math.abs(series[last] - bound) > near) continue;
      const start = approach(last, bound, tailFloor);
      if (last - start + 1 >= min && Math.abs(series[last] - bound) < Math.abs(series[start] - bound) - eps) {
        spans.push({ side, bound, start, end: last });
        break;
      }
    }
  }
  return spans;
}

/** Which limit a value has gone past, and that limit, in the variable's own unit. */
export interface LimitCue {
  side: 'above' | 'below';
  limit: number;
}

/**
 * The limit a reading lies beyond (B-112), so a run with No limits never shows 155 % of a 100 % maximum without
 * saying so. Null inside the range and exactly at either limit; a rounding hair past a limit counts as at it.
 */
export function limitCue(f: Factor, value: number): LimitCue | null {
  const { lo, hi } = limitsOf(f);
  const past = (limit: number) => Math.abs(value - limit) > 1e-9 * Math.max(1, Math.abs(limit));
  if (Number.isFinite(hi) && value > hi && past(hi)) return { side: 'above', limit: hi };
  if (Number.isFinite(lo) && value < lo && past(lo)) return { side: 'below', limit: lo };
  return null;
}
