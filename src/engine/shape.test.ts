import { describe, expect, it } from 'vitest';
import { classifyShape, type Shape, SHAPES, shapeCurve, shapeVerdict, turningPoints } from './shape';

/** 100 samples of f on u in 0..1, like a run at dt 0.1 over 10 time units. */
const curve = (f: (u: number) => number, n = 100) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));

/** A fixed pseudo-random wobble of at most ±amp, so the noisy tests are the same every run. */
const noisy = (series: number[], amp = 0.02) => {
  let seed = 12345;
  const next = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1;
  return series.map((v) => v + amp * next());
};

// Textbook formulas (Sterman, Business Dynamics ch. 4), scaled into the studio's 0..1 range.
const exponential = (rate: number) => curve((u) => 0.1 + 0.6 * (Math.exp(rate * u) - 1) / (Math.exp(rate) - 1));
const logistic = (mid: number, k = 12) => curve((u) => 0.1 + 0.7 / (1 + Math.exp(-k * (u - mid))));
const dampedSine = (damping: number, cycles: number) => curve((u) => 0.5 + 0.3 * Math.exp(-damping * u) * Math.sin(2 * Math.PI * cycles * u));
const goalSeeking = (rate: number) => curve((u) => 0.2 + 0.6 * (1 - Math.exp(-rate * u)));

describe('New behaviour shapes', () => {
  it('reads exponential growth as exponential-rise, at several growth rates', () => {
    for (const r of [2, 3, 5]) expect(classifyShape(exponential(r)), `rate ${r}`).toBe('exponential-rise');
  });

  it('reads an accelerating decline (a reinforcing loop running down) as exponential-fall', () => {
    for (const r of [2, 3, 5]) expect(classifyShape(exponential(r).map((v) => 0.8 - v + 0.1)), `rate ${r}`).toBe('exponential-fall');
  });

  it('reads logistic growth as s-curve, with the inflection early, centred or late', () => {
    for (const mid of [0.3, 0.45, 0.6]) expect(classifyShape(logistic(mid)), `mid ${mid}`).toBe('s-curve');
  });

  it('reads a damped sine as oscillation', () => {
    expect(classifyShape(dampedSine(1, 2))).toBe('oscillation');
    expect(classifyShape(dampedSine(2, 3))).toBe('oscillation');
    expect(classifyShape(dampedSine(0, 1.5))).toBe('oscillation');
  });

  it('keeps goal seeking (a rise or fall that slows down) as plain rise and fall', () => {
    for (const r of [2, 4]) {
      expect(classifyShape(goalSeeking(r))).toBe('rise');
      expect(classifyShape(goalSeeking(r).map((v) => 1 - v))).toBe('fall');
    }
  });

  it('gives the same answer with random noise of ±0.02 on top', () => {
    expect(classifyShape(noisy(exponential(3)))).toBe('exponential-rise');
    expect(classifyShape(noisy(exponential(3).map((v) => 0.9 - v)))).toBe('exponential-fall');
    expect(classifyShape(noisy(logistic(0.45)))).toBe('s-curve');
    expect(classifyShape(noisy(dampedSine(1, 2)))).toBe('oscillation');
    expect(classifyShape(noisy(goalSeeking(3)))).toBe('rise');
    expect(classifyShape(noisy(curve((u) => 0.3 + 0.4 * u)))).toBe('rise');
    expect(classifyShape(noisy(curve(() => 0.5)))).toBe('flat');
    expect(classifyShape(noisy(curve((u) => 0.4 + 0.3 * Math.sin(Math.PI * u))))).toBe('rise-fall');
  });

  it('does not count noise as turning points', () => {
    expect(turningPoints(noisy(curve(() => 0.5), 0.024))).toBe(0);
    expect(turningPoints(curve((u) => 0.5 + 0.02 * Math.sin(6 * Math.PI * u)))).toBe(0);
    expect(turningPoints(dampedSine(0, 2))).toBeGreaterThanOrEqual(3);
  });

  it('keeps a single overshoot with a small wobble after it as rise-fall', () => {
    expect(classifyShape(curve((u) => 0.3 + 0.4 * Math.sin(Math.PI * u) + 0.03 * Math.sin(8 * Math.PI * u)))).toBe('rise-fall');
  });

  it('draws ghost curves for the four new shapes that start at the factor and match their own shape', () => {
    for (const shape of ['exponential-rise', 'exponential-fall', 's-curve', 'oscillation'] as Shape[]) {
      for (const start of [0.3, 0.5, 0.7]) {
        const pts = shapeCurve(shape, start);
        expect(pts[0][1]).toBeCloseTo(start);
        expect(classifyShape(pts.map((p) => p[1])), `${shape} from ${start}`).toBe(shape);
      }
    }
  });
});

describe('Old predictions', () => {
  it('still knows the five original shapes and scores their textbook runs as a match', () => {
    const old: Array<[Shape, number[]]> = [
      ['rise', curve((u) => 0.3 + 0.4 * u)],
      ['fall', curve((u) => 0.7 - 0.4 * u)],
      ['flat', curve(() => 0.5)],
      ['rise-fall', curve((u) => 0.4 + 0.3 * Math.sin(Math.PI * u))],
      ['fall-rise', curve((u) => 0.6 - 0.3 * Math.sin(Math.PI * u))],
    ];
    for (const [shape, series] of old) {
      expect(SHAPES).toContain(shape);
      expect(shapeVerdict(shape, classifyShape(series))).toBe('match');
      expect(shapeCurve(shape, 0.5)).toHaveLength(41);
    }
  });
});

describe('Prediction verdict', () => {
  it('calls rise against an exponential or S-shaped run, and fall against an accelerating decline, the right direction', () => {
    expect(shapeVerdict('rise', 'exponential-rise')).toBe('direction');
    expect(shapeVerdict('rise', 's-curve')).toBe('direction');
    expect(shapeVerdict('fall', 'exponential-fall')).toBe('direction');
    expect(shapeVerdict('exponential-rise', 'rise')).toBe('direction');
  });

  it('calls a different direction or a different kind of shape a miss', () => {
    expect(shapeVerdict('rise', 'fall')).toBe('miss');
    expect(shapeVerdict('rise', 'exponential-fall')).toBe('miss');
    expect(shapeVerdict('rise', 'oscillation')).toBe('miss');
    expect(shapeVerdict('rise-fall', 'oscillation')).toBe('miss');
    expect(shapeVerdict('oscillation', 'oscillation')).toBe('match');
  });
});
