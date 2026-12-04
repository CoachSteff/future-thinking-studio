import { describe, expect, it } from 'vitest';
import { decodeModel, encodeModel, modelFileText } from '../lib/share';
import { normalizeModel } from './model';
import { lacksSeries, normalizeSeries, seriesAt, withoutSeries } from './series';
import { runStockFlow } from './stockflow';
import type { ScenarioModel } from './types';

const POINTS: [number, number][] = [[2, 10], [4, 30], [8, 10]];

/** Sales, a data variable, drives Stock; Push points at Sales, which a data variable ignores. */
const model = (data: unknown = { mode: 'follow', source: 'sales.csv', column: 'Sales', showOnChart: true, points: POINTS }) =>
  normalizeModel({
    schemaVersion: '2.0.0',
    meta: { id: 'm', title: 'Data', description: '', timeUnit: 'Months', horizon: 10, dt: 0.5, engine: 'stock-flow' },
    factors: [
      { id: 'sales', label: 'Sales', role: 'dynamic', initial: 50, unit: 'units', data },
      { id: 'push', label: 'Push', role: 'lever', initial: 90 },
      { id: 'stock', label: 'Stock', role: 'dynamic', kind: 'stock', initial: 0, unit: 'units' },
    ],
    links: [
      { id: 'l1', source: 'push', target: 'sales', polarity: 1, strength: 'strong', delay: 'instant', curvature: 0.2 },
      { id: 'l2', source: 'sales', target: 'stock', polarity: 1, strength: 'normal', delay: 'instant', curvature: 0.2, rate: 100 },
    ],
    loopLabels: {},
    scenarios: [],
    walkthrough: [],
  })!;

const at = (m: ScenarioModel, id: string, time: number) => {
  const r = runStockFlow(m);
  return r.values[id][r.times.indexOf(time)];
};

describe('Interpolating a data series', () => {
  it('is flat at the first row before it', () => {
    expect(seriesAt(POINTS, 0)).toBe(10);
    expect(seriesAt(POINTS, 2)).toBe(10);
  });

  it('runs on a straight line between rows', () => {
    expect(seriesAt(POINTS, 3)).toBe(20);
    expect(seriesAt(POINTS, 6)).toBe(20);
    expect(seriesAt(POINTS, 7)).toBe(15);
  });

  it('is flat at the last row after it', () => {
    expect(seriesAt(POINTS, 8)).toBe(10);
    expect(seriesAt(POINTS, 100)).toBe(10);
  });

  it('takes the mean of rows that share a time, and sorts the rows by time', () => {
    expect(normalizeSeries([[4, 30], [2, 10], [4, 50], [2, 20]])).toEqual([[2, 15], [4, 40]]);
    expect(seriesAt(normalizeSeries([[0, 0], [1, 10], [1, 30], [2, 20]]), 1)).toBe(20);
  });

  it('drops rows without two finite numbers, and keeps at most 5 000 rows', () => {
    expect(normalizeSeries([[1, 'x'], ['=1', 2], [NaN, 1], [2, Infinity], null, [3, 4]])).toEqual([[3, 4]]);
    expect(normalizeSeries(Array.from({ length: 6000 }, (_, i) => [i, i]))).toHaveLength(5000);
    expect(seriesAt([], 3)).toBeNull();
  });
});

describe('A data variable in a run', () => {
  it('follows its series, ignores its causes, and feeds its effects', () => {
    const m = model();
    expect(at(m, 'sales', 0)).toBe(10);
    expect(at(m, 'sales', 3)).toBe(20);
    expect(at(m, 'sales', 5)).toBe(25);
    expect(at(m, 'sales', 10)).toBe(10);
    // The stock collects what the series pours in: 10 a month for the first 2 months.
    expect(at(m, 'stock', 2)).toBeCloseTo(20, 5);
    expect(runStockFlow(m).linkSignals.l1.every((v) => v === 0)).toBe(true);
  });

  it('reads the series outside the variable’s limits', () => {
    const m = model({ mode: 'follow', source: 'a.csv', column: 'A', points: [[0, 500], [10, 700]] });
    m.factors[0] = { ...m.factors[0], unit: undefined };
    expect(at(m, 'sales', 5)).toBe(600);
  });

  it('runs at its starting value without its series, without errors, and says it lacks one', () => {
    const m = withoutSeries(model());
    expect(lacksSeries(m.factors[0])).toBe(true);
    const r = runStockFlow(m);
    expect(r.values.sales.every((v) => v === 50)).toBe(true);
    expect(Object.values(r.values).flat().every(Number.isFinite)).toBe(true);
  });

  it('compares instead of following: the variable runs as modelled', () => {
    const m = model({ mode: 'compare', source: 'a.csv', column: 'A', showOnChart: true, points: POINTS });
    expect(lacksSeries(m.factors[0])).toBe(false);
    const plain = { ...m, factors: m.factors.map(({ data: _data, ...f }) => f) };
    expect(runStockFlow(m).values).toEqual(runStockFlow(plain).values);
  });
});

describe('Where a series goes', () => {
  it('is kept by the model itself, as in a model saved to Mijn modellen', () => {
    expect(normalizeModel(JSON.parse(JSON.stringify(model())))!.factors[0].data).toEqual({
      mode: 'follow', source: 'sales.csv', column: 'Sales', showOnChart: true, points: POINTS,
    });
  });

  it('is left out of a share link, which still says the variable follows data', async () => {
    const m = model();
    const code = await encodeModel(m);
    const raw = new TextDecoder().decode(
      new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()),
    );
    expect(raw).not.toContain('points');
    expect(raw).not.toContain('[4,30]');
    const back = (await decodeModel(code))!;
    expect(back.factors[0].data).toEqual({ mode: 'follow', source: 'sales.csv', column: 'Sales', showOnChart: true });
    expect(lacksSeries(back.factors[0])).toBe(true);
    // The open model keeps its series.
    expect(m.factors[0].data?.points).toEqual(POINTS);
  });

  it('is left out of an exported model file', () => {
    const text = modelFileText(model());
    expect(text).not.toContain('points');
    expect(normalizeModel(JSON.parse(text))!.factors[0].data).toMatchObject({ mode: 'follow', column: 'Sales' });
  });

  it('keeps file text plain and short, and drops points that are not numbers', () => {
    const m = model({ mode: 'other', source: `<img src=x onerror=alert(1)>\u0000${'x'.repeat(200)}`, column: 7, points: [[1, 2], ['a', 3], [2]] });
    expect(m.factors[0].data!.mode).toBe('follow');
    expect(m.factors[0].data!.source).toHaveLength(80);
    expect(m.factors[0].data!.source).not.toContain('\u0000');
    expect(m.factors[0].data!.column).toBe('');
    expect(m.factors[0].data!.points).toEqual([[1, 2]]);
  });
});
