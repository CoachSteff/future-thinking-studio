import { describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { indicatorRanges, type TunnelCell, windTunnel } from './windtunnel';

const cell = (strategyId: string, values: Record<string, number[]>): TunnelCell => ({
  quadrant: 'q1',
  strategyId,
  rating: 0,
  delta: 0,
  series: [],
  values,
});

describe('indicatorRanges', () => {
  it('takes the min and max of one indicator over all cells', () => {
    const cells = [
      cell('a', { x: [50, 52, 55], y: [10, 9, 8] }),
      cell('b', { x: [50, 48, 41], y: [10, 12, 30] }),
      cell('c', { x: [50, 60, 70], y: [10, 10, 10] }),
    ];
    expect(indicatorRanges(cells, ['x', 'y'])).toEqual({ x: [41, 70], y: [8, 30] });
  });

  it('gives every cell of an indicator the same range in a starter', () => {
    const model = BUILTIN_TEMPLATES.find((m) => m.meta.id === 'agency-growth-burnout')!;
    const tunnel = windTunnel(model)!;
    expect(model.scenarios.length).toBeGreaterThanOrEqual(2);
    expect(tunnel.cells.length).toBe(model.scenarios.length * 4);
    const ranges = indicatorRanges(tunnel.cells, tunnel.indicatorIds);
    for (const id of tunnel.indicatorIds) {
      const every = tunnel.cells.flatMap((c) => c.values[id]);
      expect(ranges[id]).toEqual([Math.min(...every), Math.max(...every)]);
      // Some cell reaches the bottom and some cell reaches the top of the shared scale.
      expect(tunnel.cells.some((c) => c.values[id].includes(ranges[id][0]))).toBe(true);
      expect(tunnel.cells.some((c) => c.values[id].includes(ranges[id][1]))).toBe(true);
    }
    for (const c of tunnel.cells) expect(Object.values(c.values).every((v) => v.length === tunnel.times.length)).toBe(true);
  });

  it('leaves out an indicator no cell has values for', () => {
    expect(indicatorRanges([cell('a', { x: [1, 2] })], ['x', 'missing'])).toEqual({ x: [1, 2] });
  });
});
