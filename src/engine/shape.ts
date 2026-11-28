/** The five behaviour shapes a participant can predict, in plain words. */
export type Shape = 'rise' | 'fall' | 'flat' | 'rise-fall' | 'fall-rise';
export const SHAPES: Shape[] = ['rise', 'fall', 'flat', 'rise-fall', 'fall-rise'];

/** A change smaller than this (on the 0..1 scale) counts as "about the same". */
const THRESHOLD = 0.05;

/**
 * Which of the five shapes a series follows. A peak or dip in the middle that stands out from both ends
 * beats the overall trend, because "rises, then falls back" is the lesson most workshop models teach.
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
  const peak = max - Math.max(start, end);
  const dip = Math.min(start, end) - min;
  if (peak > THRESHOLD && peak >= dip && max - start > THRESHOLD) return 'rise-fall';
  if (dip > THRESHOLD && min < start - THRESHOLD) return 'fall-rise';
  if (end - start > THRESHOLD) return 'rise';
  if (start - end > THRESHOLD) return 'fall';
  return 'flat';
}

/** An idealised curve for a shape, starting at `start`, as [time 0..1, value 0..1] points: the prediction's ghost line. */
export function shapeCurve(shape: Shape, start: number, points = 40): Array<[number, number]> {
  const up = Math.min(0.95, start + 0.28) - start;
  const down = start - Math.max(0.05, start - 0.28);
  return Array.from({ length: points + 1 }, (_, i) => {
    const u = i / points;
    const ease = (1 - Math.cos(Math.PI * u)) / 2;
    const bump = Math.sin(Math.PI * u);
    const y =
      shape === 'rise'
        ? start + up * ease
        : shape === 'fall'
          ? start - down * ease
          : shape === 'rise-fall'
            ? start + up * bump
            : shape === 'fall-rise'
              ? start - down * bump
              : start;
    return [u, y];
  });
}
