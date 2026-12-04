import type { Factor, ScenarioModel } from './types';

/** The most rows a data series keeps, the same limit an upload is checked against. */
export const MAX_SERIES_POINTS = 5000;
/** The longest file name or column header kept with a series. */
export const MAX_SERIES_LABEL = 80;

/**
 * Pairs of [time, value] as a series: finite numbers only, sorted by time, and one point per time (the mean of the
 * rows that share it). At most `MAX_SERIES_POINTS` rows are read.
 */
export function normalizeSeries(rows: readonly unknown[]): [number, number][] {
  const byTime = new Map<number, { sum: number; count: number }>();
  for (const row of rows.slice(0, MAX_SERIES_POINTS)) {
    if (!Array.isArray(row)) continue;
    const [t, v] = row;
    if (typeof t !== 'number' || typeof v !== 'number' || !Number.isFinite(t) || !Number.isFinite(v)) continue;
    const at = byTime.get(t);
    if (at) (at.sum += v), at.count++;
    else byTime.set(t, { sum: v, count: 1 });
  }
  return [...byTime].sort((a, b) => a[0] - b[0]).map(([t, { sum, count }]) => [t, sum / count]);
}

/**
 * The series at time `t`: on a straight line between the rows around it, flat at the first row's value before it
 * and at the last row's value after it. `points` is sorted with one point per time; null when empty.
 */
export function seriesAt(points: readonly (readonly [number, number])[], t: number): number | null {
  if (points.length === 0) return null;
  if (t <= points[0][0]) return points[0][1];
  const last = points[points.length - 1];
  if (t >= last[0]) return last[1];
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid][0] <= t) lo = mid;
    else hi = mid;
  }
  const [t0, v0] = points[lo];
  const [t1, v1] = points[hi];
  return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
}

/** A variable whose value is an uploaded series. */
export const isDataVariable = (f: Pick<Factor, 'data'>) => f.data?.mode === 'follow';
/** A data variable whose series was left out (a shared or exported copy): it runs at its starting value. */
export const lacksSeries = (f: Pick<Factor, 'data'>) => isDataVariable(f) && !f.data?.points?.length;

/**
 * The model without any uploaded series, for everything that leaves Mijn modellen: share links, exported files,
 * templates. Which variable a series belonged to, and its file and column, stay.
 */
export function withoutSeries(model: ScenarioModel): ScenarioModel {
  if (!model.factors.some((f) => f.data?.points)) return model;
  return {
    ...model,
    factors: model.factors.map((f) => {
      if (!f.data?.points) return f;
      const { points: _points, ...data } = f.data;
      return { ...f, data };
    }),
  };
}
