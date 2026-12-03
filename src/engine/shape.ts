/**
 * The behaviour shapes a participant can predict, in plain words. The first five are the originals and
 * stay valid in every older run; the other four are the reference modes the archetypes teach (Sterman,
 * Business Dynamics ch. 4): exponential growth and its mirror, S-shaped growth and oscillation.
 */
export type Shape =
  | 'rise'
  | 'fall'
  | 'flat'
  | 'rise-fall'
  | 'fall-rise'
  | 'exponential-rise'
  | 'exponential-fall'
  | 's-curve'
  | 'oscillation';

/** In the order the prediction picker shows them: rising, falling, level, one turn, waves. */
export const SHAPES: Shape[] = [
  'rise',
  'exponential-rise',
  's-curve',
  'fall',
  'exponential-fall',
  'flat',
  'rise-fall',
  'fall-rise',
  'oscillation',
];

/** A change smaller than this (on the 0..1 scale) counts as "about the same". */
const THRESHOLD = 0.05;

/** The run is cut into this many equal time segments to read its curvature. */
const SEGMENTS = 5;

/**
 * How many times the series turns, counting a turn only once the value has moved back more than
 * THRESHOLD from its last high or low. Wiggles smaller than that, such as `random()` noise, never count.
 */
export function turningPoints(series: number[], threshold = THRESHOLD): number {
  let turns = 0;
  let dir = 0;
  let hi = series[0];
  let lo = series[0];
  for (const v of series) {
    if (v > hi) hi = v;
    if (v < lo) lo = v;
    if (dir >= 0 && hi - v > threshold) {
      if (dir > 0) turns++;
      dir = -1;
      lo = v;
    } else if (dir <= 0 && v - lo > threshold) {
      if (dir < 0) turns++;
      dir = 1;
      hi = v;
    }
  }
  return turns;
}

/**
 * The change in each of SEGMENTS equal time slices, read from values averaged over a tenth of the run
 * around each slice boundary, so step noise does not decide the curvature.
 */
function segmentChanges(series: number[]): number[] {
  const n = series.length;
  const half = Math.max(1, Math.round(n / 20));
  const at = (i: number) => {
    const lo = Math.max(0, i - half);
    const hi = Math.min(n - 1, i + half);
    let sum = 0;
    for (let j = lo; j <= hi; j++) sum += series[j];
    return sum / (hi - lo + 1);
  };
  const marks = Array.from({ length: SEGMENTS + 1 }, (_, k) => at(Math.round((k * (n - 1)) / SEGMENTS)));
  return marks.slice(1).map((v, k) => v - marks[k]);
}

/**
 * Which shape a series follows, tried in this order:
 *
 * - oscillation: at least 2 turning points, each a swing larger than THRESHOLD (see `turningPoints`).
 * - rise-fall / fall-rise: a peak or dip in the middle that stands out from both ends beats the overall
 *   trend, because "rises, then falls back" is the lesson most workshop models teach.
 * - Otherwise the trend: rises (or falls) by more than THRESHOLD, else flat. A trend is then read from
 *   the change in each fifth of the run (`segmentChanges`), only when no fifth goes against it by more
 *   than THRESHOLD / 2:
 *   - s-curve (rising only): the fastest fifth is one of the middle three (an inflection inside the
 *     run), the first fifth changes at most 60% of the fastest (slow start) and the last fifth at most
 *     35% of it (a plateau).
 *   - exponential-rise / exponential-fall: the change keeps speeding up (convex rise, or a decline that
 *     accelerates like a reinforcing loop running down): the last fifth is the fastest and changes at
 *     least twice as much as the first. A decline that slows down towards a floor is goal seeking, so
 *     plain `fall`, as a rise that slows down towards a goal is plain `rise`.
 *   - rise / fall: any other steady trend (straight, or slowing towards a goal).
 */
export function classifyShape(series: number[]): Shape {
  if (series.length < 2) return 'flat';
  const start = series[0];
  const end = series[series.length - 1];
  let max = -Infinity;
  let min = Infinity;
  for (const v of series) {
    if (v > max) max = v;
    if (v < min) min = v;
  }
  if (turningPoints(series) >= 2) return 'oscillation';
  const peak = max - Math.max(start, end);
  const dip = Math.min(start, end) - min;
  if (peak > THRESHOLD && peak >= dip && max - start > THRESHOLD) return 'rise-fall';
  if (dip > THRESHOLD && min < start - THRESHOLD) return 'fall-rise';
  const up = end - start > THRESHOLD;
  const down = start - end > THRESHOLD;
  if (!up && !down) return 'flat';
  if (series.length > 2 * SEGMENTS) {
    const c = segmentChanges(series).map((d) => (up ? d : -d));
    if (c.every((d) => d > -THRESHOLD / 2)) {
      const fastest = Math.max(...c);
      const k = c.indexOf(fastest);
      if (up && k > 0 && k < SEGMENTS - 1 && c[0] <= 0.6 * fastest && c[SEGMENTS - 1] <= 0.35 * fastest) return 's-curve';
      if (k === SEGMENTS - 1 && c[SEGMENTS - 1] >= 2 * Math.max(c[0], 0)) return up ? 'exponential-rise' : 'exponential-fall';
    }
  }
  return up ? 'rise' : 'fall';
}

/** The verdict on a prediction: the same shape, a related shape that moves the same way, or a different one. */
export type ShapeVerdict = 'match' | 'direction' | 'miss';

const RISING: Shape[] = ['rise', 'exponential-rise', 's-curve'];
const FALLING: Shape[] = ['fall', 'exponential-fall'];

/** `rise` against an exponential or S-shaped run (and `fall` against an accelerating decline) is the right direction, not wrong. */
export function shapeVerdict(predicted: Shape, actual: Shape): ShapeVerdict {
  if (predicted === actual) return 'match';
  if ((RISING.includes(predicted) && RISING.includes(actual)) || (FALLING.includes(predicted) && FALLING.includes(actual))) return 'direction';
  return 'miss';
}

/** An idealised curve for a shape, starting at `start`, as [time 0..1, value 0..1] points: the prediction's ghost line. */
export function shapeCurve(shape: Shape, start: number, points = 40): Array<[number, number]> {
  const up = Math.min(0.95, start + 0.28) - start;
  const down = start - Math.max(0.05, start - 0.28);
  const wave = Math.max(0, Math.min(0.25, 0.97 - start, start - 0.03));
  return Array.from({ length: points + 1 }, (_, i) => {
    const u = i / points;
    // Steady change for the plain trend, so it stays apart from the S-curve and the exponential.
    const ease = u;
    const bump = Math.sin(Math.PI * u);
    const grow = (Math.exp(3 * u) - 1) / (Math.exp(3) - 1);
    const logistic = (x: number) => 1 / (1 + Math.exp(-10 * (x - 0.45)));
    const s = (logistic(u) - logistic(0)) / (logistic(1) - logistic(0));
    const y =
      shape === 'rise'
        ? start + up * ease
        : shape === 'fall'
          ? start - down * ease
          : shape === 'rise-fall'
            ? start + up * bump
            : shape === 'fall-rise'
              ? start - down * bump
              : shape === 'exponential-rise'
                ? start + up * grow
                : shape === 'exponential-fall'
                  ? start - down * grow
                  : shape === 's-curve'
                    ? start + up * s
                    : shape === 'oscillation'
                      ? start + wave * Math.exp(-1.2 * u) * Math.sin(3 * Math.PI * u)
                      : start;
    return [u, y];
  });
}
