import { useMemo, useRef } from 'react';
import { engineFor } from '../engine/engine';
import type { ScenarioModel } from '../engine/types';

/**
 * Only what changes the behaviour. Moving a card, renaming a variable or reshaping an arrow keeps the run going;
 * changing a starting level, a polarity or a delay starts it over.
 */
/** A number per series, so a new upload changes the key without writing thousands of points into it. */
const seriesIds = new WeakMap<object, number>();
let nextSeries = 1;
const seriesId = (points: object | undefined) => {
  if (!points) return 0;
  if (!seriesIds.has(points)) seriesIds.set(points, nextSeries++);
  return seriesIds.get(points);
};

export function behaviourKey(m: ScenarioModel): string {
  return JSON.stringify([
    m.meta.horizon,
    m.meta.dt,
    m.meta.engine,
    m.meta.seed,
    m.meta.paceHorizon,
    m.factors.map((f) => [f.id, f.label, f.role, f.initial, f.kind, f.min, f.max, f.formula, f.data?.mode, seriesId(f.data?.points)]),
    m.links.map((l) => [l.id, l.source, l.target, l.polarity, l.limit, l.strength, l.delay, l.rate, l.delayTime]),
  ]);
}

/** Only what changes the feedback loops: which variables exist, the arrows between them and the loop names. */
export function loopsKey(m: ScenarioModel): string {
  return JSON.stringify([m.factors.map((f) => f.id), m.links.map((l) => [l.id, l.source, l.target, l.polarity, l.limit, l.delay]), m.loopLabels]);
}

/** The model's feedback loops, found again only when its structure changes, not on every pixel of a drag. */
export function useLoops(model: ScenarioModel) {
  const ref = useRef(model);
  ref.current = model;
  const key = loopsKey(model);
  return useMemo(() => engineFor(ref.current).loops(ref.current), [key]);
}

/** A value computed from the model's behaviour only: recomputed when `behaviourKey` changes, not on a drag. */
export function useBehaviourMemo<T>(model: ScenarioModel, fn: (m: ScenarioModel) => T, deps: unknown[] = []): T {
  const ref = useRef(model);
  ref.current = model;
  const key = behaviourKey(model);
  return useMemo(() => fn(ref.current), [key, ...deps]);
}
