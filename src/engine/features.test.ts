import { describe, expect, it } from 'vitest';
import {
  acceleration,
  finalError,
  inflection,
  magnitude,
  maxDifference,
  monotone,
  moves,
  overshoot,
  peak,
  plateau,
  range,
  stall,
  trough,
  turningPoints,
} from './features';

// The instrument is checked on curves whose shape is known exactly, before it scores any simulation.
const sample = (f: (t: number) => number, horizon: number, dt = 0.1) => Array.from({ length: Math.round(horizon / dt) + 1 }, (_, i) => f(i * dt));

const exponential = sample((t) => 10 * Math.exp(0.1 * t), 36);
const logistic = sample((t) => 100 / (1 + 49 * Math.exp(-0.4 * t)), 60);
/** Goal seeking from 20 to 80 with a time constant of 4. */
const approach = sample((t) => 80 - 60 * Math.exp(-t / 4), 36);
/** Around 80, starting at 20: a damped oscillation that settles on 80. */
const damped = sample((t) => 80 - 60 * Math.exp(-0.05 * t) * Math.cos(t), 6 * Math.PI);
const flat = sample(() => 50, 24);
const ramp = sample((t) => 10 + 2 * t, 24);
/** Rises to a peak at t = 20, then falls back: overshoot and collapse. */
const hump = sample((t) => 10 + 80 * Math.exp(-(((t - 20) / 8) ** 2)), 60);
/** Exponential growth that hits a hard ceiling at 100: a kink, not a bend. */
const clamped = sample((t) => Math.min(100, 10 * Math.exp(0.2 * t)), 36);

describe('range, magnitude and moves', () => {
  it('measures the size of a curve', () => {
    expect(range(ramp)).toBeCloseTo(48, 9);
    expect(magnitude(ramp)).toBeCloseTo(58, 9);
    expect(magnitude([0, 0.2])).toBe(1);
    expect(range(flat)).toBe(0);
  });

  it('tells a flat curve from one that moves', () => {
    expect(moves(flat)).toBe(false);
    for (const v of [exponential, logistic, approach, damped, ramp, hump]) expect(moves(v)).toBe(true);
    expect(moves(sample((t) => 50 + 0.1 * Math.sin(t), 24))).toBe(false);
  });
});

describe('monotone', () => {
  it('holds for curves that only go one way', () => {
    for (const v of [exponential, logistic, approach, ramp, clamped]) {
      expect(monotone(v, 'up')).toBe(true);
      expect(monotone(v, 'down')).toBe(false);
    }
    expect(monotone(ramp.map((x) => -x), 'down')).toBe(true);
  });

  it('fails for curves that turn back, and holds both ways for a flat one', () => {
    expect(monotone(damped, 'up')).toBe(false);
    expect(monotone(hump, 'up')).toBe(false);
    expect(monotone(flat, 'up')).toBe(true);
    expect(monotone(flat, 'down')).toBe(true);
  });

  it('ignores ripple smaller than its tolerance', () => {
    const rippled = ramp.map((x, i) => x + (i % 2 ? 0.2 : 0));
    expect(monotone(rippled, 'up')).toBe(true);
    expect(monotone(rippled, 'up', 0)).toBe(false);
  });
});

describe('turning points', () => {
  it('counts none on monotone and flat curves', () => {
    for (const v of [exponential, logistic, approach, ramp, flat, clamped]) expect(turningPoints(v)).toBe(0);
  });

  it('counts the peak of a hump', () => {
    expect(turningPoints(hump)).toBe(1);
  });

  it('counts every swing of a sine and of a damped oscillation', () => {
    expect(turningPoints(sample((t) => Math.sin(t), 4 * Math.PI, 0.01))).toBe(4);
    // Extremes of -cos(t) at pi, 2 pi, ..., 5 pi on [0, 6 pi]; all swing more than 5% of the range.
    expect(turningPoints(damped)).toBe(5);
  });

  it('ignores swings smaller than its tolerance', () => {
    // The first trough swings back by about 10% of the range, the next peak by about 1%.
    const fading = sample((t) => Math.exp(-0.8 * t) * Math.cos(t), 6 * Math.PI);
    expect(turningPoints(fading)).toBe(1);
    expect(turningPoints(fading, 0.001)).toBeGreaterThanOrEqual(2);
  });
});

describe('inflection', () => {
  it('finds the bend of a logistic curve where it is steepest', () => {
    // 100 / (1 + 49 e^(-0.4 t)) is steepest at t = ln(49) / 0.4, about 9.73, of 60.
    expect(inflection(logistic)).toBeCloseTo(Math.log(49) / 0.4 / 60, 2);
    expect(inflection(logistic.map((x) => 100 - x))).toBeCloseTo(Math.log(49) / 0.4 / 60, 2);
  });

  it('finds none on an exponential, a goal-seeking curve, a ramp, a flat line or a hard ceiling', () => {
    for (const v of [exponential, approach, ramp, flat, clamped]) expect(inflection(v)).toBeNull();
  });
});

describe('plateau', () => {
  it('holds when the last 20% changes by less than 2% of the range', () => {
    expect(plateau(logistic)).toBe(true);
    expect(plateau(approach)).toBe(true);
    expect(plateau(flat)).toBe(true);
    expect(plateau(clamped)).toBe(true);
  });

  it('fails for curves that still move at the end', () => {
    for (const v of [exponential, ramp]) expect(plateau(v)).toBe(false);
    // The last 20% of a short logistic still climbs.
    expect(plateau(sample((t) => 100 / (1 + 49 * Math.exp(-0.4 * t)), 15))).toBe(false);
  });
});

describe('acceleration', () => {
  it('is above 1 for exponential growth, 1 for a ramp and below 1 for growth that slows', () => {
    // e^(0.1 t) over 36: the last third moves e^2.4 times as much as the first.
    expect(acceleration(exponential)).toBeCloseTo(Math.exp(2.4), 1);
    expect(acceleration(ramp)).toBeCloseTo(1, 9);
    expect(acceleration(approach)).toBeLessThan(0.1);
    expect(acceleration(logistic)).toBeLessThan(0.1);
  });

  it('is 0 for a flat curve', () => {
    expect(acceleration(flat)).toBe(0);
  });
});

describe('overshoot and final error', () => {
  it('measures nothing past the goal for a smooth approach, and how close it ends', () => {
    expect(overshoot(approach, 80)).toBe(0);
    // 60 e^(-9) left of a distance of 60.
    expect(finalError(approach, 80)).toBeCloseTo(100 * Math.exp(-9), 6);
  });

  it('measures the first swing past the goal of a damped oscillation', () => {
    // The first peak, at t = pi: 60 e^(-0.05 pi) past 80, of a distance of 60.
    expect(overshoot(damped, 80)).toBeCloseTo(100 * Math.exp(-0.05 * Math.PI), 0);
    expect(finalError(damped, 80)).toBeCloseTo(100 * Math.exp(-0.3 * Math.PI), 1);
  });

  it('works downwards too', () => {
    expect(overshoot(damped.map((x) => 100 - x), 20)).toBeCloseTo(100 * Math.exp(-0.05 * Math.PI), 0);
    expect(finalError(approach.map((x) => -x), -80)).toBeCloseTo(100 * Math.exp(-9), 6);
  });
});

describe('peak, trough and stall', () => {
  it('finds the peak of a hump where it is', () => {
    const p = peak(hump);
    expect(p.at).toBeCloseTo(20 / 60, 2);
    expect(p.value).toBeCloseTo(90, 6);
    expect(trough(hump.map((x) => -x)).at).toBeCloseTo(20 / 60, 2);
  });

  it('puts the peak of monotone growth at its end and the trough at its start', () => {
    expect(peak(exponential).at).toBe(1);
    expect(trough(exponential).at).toBe(0);
  });

  it('reads growth that has stopped as stalled, and growth that goes on as not', () => {
    expect(stall(logistic)).toBeLessThan(0.01);
    expect(stall(ramp)).toBeCloseTo(1, 9);
    expect(stall(exponential)).toBeCloseTo(1, 9);
  });
});

describe('maxDifference', () => {
  it('is 0 for the same curve, and the largest gap as a share of the size otherwise', () => {
    expect(maxDifference(ramp, ramp)).toBe(0);
    expect(maxDifference(ramp, ramp.map((x) => x + 0.58))).toBeCloseTo(0.01, 9);
  });
});
