import { describe, expect, it } from 'vitest';
import { engineFor } from '../engine/engine';
import type { CausalLink, ScenarioModel } from '../engine/types';
import { starterById } from '../templates/byId';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { behaviourKey, loopsKey } from './modelKeys';

/**
 * One change per field of CausalLink. The type lists every field, so a new link field fails `tsc -b` until it is
 * added here, and then this test says whether behaviourKey and loopsKey must see it.
 */
const CHANGES: { [K in keyof Required<CausalLink>]: (l: CausalLink, m: ScenarioModel) => CausalLink[K] } = {
  id: () => 'renamed',
  source: (l, m) => m.factors.find((f) => f.id !== l.source && f.id !== l.target)!.id,
  target: (l, m) => m.factors.find((f) => f.id !== l.source && f.id !== l.target)!.id,
  polarity: (l) => (l.polarity === 1 ? -1 : 1),
  strength: (l) => (l.strength === 'strong' ? 'gentle' : 'strong'),
  delay: (l) => (l.delay === 'long' ? 'instant' : 'long'),
  curvature: (l) => l.curvature + 0.3,
  skew: () => 0.3,
  sourcePort: () => 'e:0.3',
  targetPort: () => 'w:0.3',
  label: () => 'a label',
  rate: () => 40,
  delayTime: () => 7,
  limit: (l) => !l.limit,
};

/** The fields that change the discount spiral's run or its loops, as found by running it; they guard against a vacuous pass. */
const CHANGES_RUN = ['source', 'target', 'polarity', 'strength', 'delay', 'rate', 'delayTime', 'limit'];
const CHANGES_LOOPS = ['id', 'source', 'target', 'polarity', 'limit'];

const run = (m: ScenarioModel) => JSON.stringify(engineFor(m).run(m).values);
const loops = (m: ScenarioModel) => JSON.stringify(engineFor(m).loops(m).map((l) => [l.key, l.code, l.type, l.linkIds]));

describe('modelKeys', () => {
  const base = starterById('discount-death-spiral');
  // Pressure to discounts: an arrow set by the words (no ƒx rate), so every run field of it reaches the run.
  const i = base.links.findIndex((l) => l.id === 'd1');
  const changed = (field: keyof CausalLink): ScenarioModel => {
    const links = structuredClone(base.links);
    (links[i] as unknown as Record<string, unknown>)[field] = CHANGES[field](links[i], base);
    return { ...base, links };
  };
  const fields = Object.keys(CHANGES) as (keyof CausalLink)[];

  it.each(fields)('behaviourKey changes when link.%s changes the run', (field) => {
    const m = changed(field);
    if (run(m) !== run(base)) expect(behaviourKey(m)).not.toBe(behaviourKey(base));
  });

  it.each(fields)('loopsKey changes when link.%s changes the loops', (field) => {
    const m = changed(field);
    if (loops(m) !== loops(base)) expect(loopsKey(m)).not.toBe(loopsKey(base));
  });

  it('every field a starter link carries is listed above', () => {
    const seen = new Set(BUILTIN_TEMPLATES.flatMap((m) => m.links.flatMap((l) => Object.keys(l))));
    expect([...seen].filter((k) => !(k in CHANGES))).toEqual([]);
  });

  it('the changes above do reach the run and the loops', () => {
    expect(i).toBeGreaterThanOrEqual(0);
    expect(fields.filter((f) => run(changed(f)) !== run(base))).toEqual(CHANGES_RUN);
    expect(fields.filter((f) => loops(changed(f)) !== loops(base))).toEqual(CHANGES_LOOPS);
  });
});
