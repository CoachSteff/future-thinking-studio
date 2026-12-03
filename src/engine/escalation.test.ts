import { describe, expect, it } from 'vitest';
import { BASE, buildModel, measure, simulate } from './conformance';
import { REFERENCE_CASES } from './referenceModes';
import type { ScenarioModel } from './types';

// B-073: why escalation drawn with "A relative to B" cannot climb, and which drawing does (docs/model-rules.md).
const escalation = REFERENCE_CASES.find((c) => c.id === 'escalation')!;
const activityAsStock = (m: ScenarioModel) => m.factors.forEach((f) => f.id.startsWith('act') && (f.kind = 'stock'));
const direct = (m: ScenarioModel) => {
  m.links = m.links.filter((l) => l.source !== 'rel' && l.target !== 'rel');
  m.links.push({ ...m.links[0], id: 'x1', source: 'resA', target: 'threatB', polarity: 1 }, { ...m.links[0], id: 'x2', source: 'resB', target: 'threatA', polarity: 1 });
};
const run = (strength: 'gentle' | 'normal' | 'strong', ...tweaks: ((m: ScenarioModel) => void)[]) => {
  const { model, nudges } = buildModel(escalation, 'b', { ...BASE, strength });
  tweaks.forEach((t) => t(model));
  return simulate(model, nudges);
};

describe('escalation through "A relative to B"', () => {
  it('keeps the sum of both activities after the first move, so neither keeps climbing', () => {
    for (const strength of ['gentle', 'normal', 'strong'] as const)
      for (const r of [run(strength), run(strength, activityAsStock)]) {
        const sum = r.values.actA.map((a, k) => a + r.values.actB[k]);
        for (const s of sum.slice(r.times.findIndex((t) => t > 1))) expect(s).toBeCloseTo(110, 6);
      }
  });

  it('climbs faster and faster when each party reads the other directly and its activity is a stock', () => {
    const r = run('gentle', direct, activityAsStock);
    const from = r.times.findIndex((t) => t >= 1);
    for (const cr of escalation.criteria) expect(measure(cr, r, from).pass, `${cr.variable}.${cr.kind}`).toBe(true);
  });
});
