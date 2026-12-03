/**
 * Shape features of a simulated curve, for scoring a run against a textbook reference mode (see
 * `referenceModes.ts` and `conformance.ts`). Every function is pure and reads one series of values at equal
 * time steps; tolerances are shares of the series' own range or size, so a curve in an index and one in
 * clients are measured alike.
 */

/** Highest minus lowest value. */
export function range(v: number[]): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (const x of v) {
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  return v.length ? hi - lo : 0;
}

/** The size of the numbers in a series: its largest absolute value, at least 1, so a change can be read as a share. */
export function magnitude(v: number[]): number {
  let m = 1;
  for (const x of v) if (Math.abs(x) > m) m = Math.abs(x);
  return m;
}

/** Whether the curve moves at all: its range is at least `tol` of its magnitude. */
export function moves(v: number[], tol = 0.01): boolean {
  return range(v) >= tol * magnitude(v);
}

/**
 * Whether the curve only goes one way: no step back larger than `tol` of its range from the furthest point
 * so far. A flat curve is monotone both ways.
 */
export function monotone(v: number[], dir: 'up' | 'down', tol = 0.02): boolean {
  const slack = tol * range(v);
  let best = v[0];
  for (const x of v) {
    if (dir === 'up' ? x > best : x < best) best = x;
    else if (Math.abs(best - x) > slack) return false;
  }
  return true;
}

/**
 * How often the curve changes direction: peaks and troughs, counted with hysteresis, so only a swing of more
 * than `tol` of the range from the last extreme counts and numerical ripple does not.
 */
export function turningPoints(v: number[], tol = 0.05): number {
  if (v.length < 3) return 0;
  const slack = tol * range(v);
  if (slack <= 0) return 0;
  let dir = 0;
  let lo = v[0];
  let hi = v[0];
  let extreme = v[0];
  let count = 0;
  for (const x of v) {
    if (dir === 0) {
      hi = Math.max(hi, x);
      lo = Math.min(lo, x);
      if (x - lo > slack) dir = 1;
      else if (hi - x > slack) dir = -1;
      extreme = x;
    } else if (dir * (x - extreme) > 0) {
      extreme = x;
    } else if (Math.abs(x - extreme) > slack) {
      count++;
      dir = -dir;
      extreme = x;
    }
  }
  return count;
}

/** The per-step change, v[i+1] - v[i]. */
const slopes = (v: number[]) => v.slice(1).map((x, i) => x - v[i]);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/**
 * Where a monotone curve turns from speeding up to slowing down, as a share of its length (0..1), or null.
 * The steepest step must lie inside the curve (between 5% and 95%), be at least 1.5 times as steep as both
 * ends, and the slope must rise into it and fall out of it gradually: 5% of the length before and after, the
 * slope is still at least a quarter of the peak. So an exponential (steepest at the end), a ramp (no peak)
 * and growth that hits a hard ceiling (a kink, not a bend) have none.
 */
export function inflection(v: number[]): number | null {
  const d = slopes(v);
  const n = d.length;
  if (n < 20) return null;
  const sign = Math.sign(v[v.length - 1] - v[0]) || 1;
  const s = d.map((x) => x * sign);
  let at = 0;
  for (let i = 1; i < n; i++) if (s[i] > s[at]) at = i;
  const peak = s[at];
  if (peak <= 0 || at < 0.05 * n || at > 0.95 * n) return null;
  const edge = Math.max(1, Math.round(0.05 * n));
  const ends = Math.max(Math.abs(mean(s.slice(0, edge))), Math.abs(mean(s.slice(n - edge))));
  if (peak < 1.5 * ends) return null;
  const before = s[Math.max(0, at - edge)];
  const after = s[Math.min(n - 1, at + edge)];
  if (before < 0.25 * peak || after < 0.25 * peak) return null;
  return (at + 0.5) / n;
}

/** Whether the curve has levelled off: over its last `tail` share, it changes by less than `tol` of its range. */
export function plateau(v: number[], tail = 0.2, tol = 0.02): boolean {
  const from = Math.min(v.length - 1, Math.floor(v.length * (1 - tail)));
  return range(v.slice(from)) <= tol * range(v);
}

/**
 * How much faster the curve moves in its last third than in its first, in its overall direction: above 1 for
 * growth that speeds up (exponential), about 1 for a ramp, below 1 for growth that slows down. Infinity when
 * the first third does not move at all and the last does.
 */
export function acceleration(v: number[]): number {
  const n = v.length - 1;
  const third = Math.max(1, Math.floor(n / 3));
  const sign = Math.sign(v[n] - v[0]) || 1;
  const first = (v[third] - v[0]) * sign;
  const last = (v[n] - v[n - third]) * sign;
  if (first <= 0) return last > 0 ? Infinity : 0;
  return last / first;
}

/**
 * How far the curve runs past its goal, in percent of the distance it had to travel to get there
 * (|goal - start|). 0 when it never passes the goal. When it starts at the goal, any excursion counts against
 * the curve's magnitude instead.
 */
export function overshoot(v: number[], goal: number): number {
  const gap = goal - v[0];
  if (Math.abs(gap) < 1e-9) return (100 * range(v)) / magnitude(v);
  const dir = Math.sign(gap);
  let past = 0;
  for (const x of v) past = Math.max(past, dir * (x - goal));
  return (100 * past) / Math.abs(gap);
}

/** How far the last value is from the goal, in percent of the distance from the start to the goal. */
export function finalError(v: number[], goal: number): number {
  const gap = Math.abs(goal - v[0]);
  const miss = Math.abs(v[v.length - 1] - goal);
  return (100 * miss) / Math.max(gap, 1e-9 * magnitude(v));
}

/** The highest point: its index, its place as a share of the curve's length (0..1), and its value. */
export function peak(v: number[]): { index: number; at: number; value: number } {
  let index = 0;
  for (let i = 1; i < v.length; i++) if (v[i] > v[index]) index = i;
  return { index, at: index / Math.max(1, v.length - 1), value: v[index] };
}

/** The lowest point, as {@link peak}. */
export function trough(v: number[]): { index: number; at: number; value: number } {
  const p = peak(v.map((x) => -x));
  return { ...p, value: -p.value };
}

/**
 * Whether growth stalls: how steep the curve still is over its last `tail` share, as a share of its steepest
 * stretch of the same length, in its overall direction. Near 0 when it has levelled off or turned back.
 */
export function stall(v: number[], tail = 0.2): number {
  const n = v.length - 1;
  const w = Math.max(1, Math.floor(n * tail));
  const sign = Math.sign(v[n] - v[0]) || 1;
  let steepest = 0;
  for (let i = w; i <= n; i++) steepest = Math.max(steepest, (v[i] - v[i - w]) * sign);
  if (steepest <= 0) return 0;
  return Math.max(0, ((v[n] - v[n - w]) * sign) / steepest);
}

/** Largest gap between two curves of the same length, as a share of the first curve's magnitude. */
export function maxDifference(a: number[], b: number[]): number {
  let worst = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
  return worst / magnitude(a);
}
