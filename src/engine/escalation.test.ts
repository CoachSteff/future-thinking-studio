import { describe, expect, it } from 'vitest';
import { BASE, buildModel, heldFrom, measure, simulate } from './conformance';
import { LINEAR_ONLY_CASES, REFERENCE_CASES, type ReferenceCase } from './referenceModes';
import type { ScenarioModel } from './types';

// B-073: why escalation drawn with "A relative to B" cannot climb, and that the diagram with stocks and a wish to
// be ahead does (docs/model-rules.md).
const relative = LINEAR_ONLY_CASES.find((c) => c.id === 'escalation-relative')!;
const escalation = REFERENCE_CASES.find((c) => c.id === 'escalation')!;
const activityAsStock = (m: ScenarioModel) => m.factors.forEach((f) => f.id.startsWith('act') && (f.kind = 'stock'));
const run = (c: ReferenceCase, strength: 'gentle' | 'normal' | 'strong', tweak?: (m: ScenarioModel) => void) => {
  const { model, nudges } = buildModel(c, 'b', { ...BASE, strength });
  tweak?.(model);
  return { model, r: simulate(model, nudges) };
};

describe('escalation through "A relative to B"', () => {
  it('keeps the sum of both activities after the first move, so neither keeps climbing', () => {
    for (const strength of ['gentle', 'normal', 'strong'] as const)
      for (const { r } of [run(relative, strength), run(relative, strength, activityAsStock)]) {
        const sum = r.values.actA.map((a, k) => a + r.values.actB[k]);
        for (const s of sum.slice(r.times.findIndex((t) => t > 1))) expect(s).toBeCloseTo(110, 6);
      }
  });
});

describe('escalation with stocks and a wish to be ahead', () => {
  it('climbs faster and faster at every strength', () => {
    for (const strength of ['gentle', 'normal', 'strong'] as const) {
      const { model, r } = run(escalation, strength);
      const from = r.times.findIndex((t) => t >= 1);
      const held = heldFrom(model, r, escalation.carriers);
      for (const cr of escalation.criteria) expect(measure(cr, r, from, held).pass, `${strength} ${cr.variable}.${cr.kind}`).toBe(true);
    }
  });
});
