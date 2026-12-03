import { describe, expect, it } from 'vitest';
import { buildModel, criterionId, measure, simulate } from './conformance';
import { isFlatRun, STEP_POINTS, STEP_TIME } from './flat';
import { REFERENCE_CASES, type ReferenceCase } from './referenceModes';

/**
 * The disturbance test on every B-062 reference case as a participant draws it (style (a): every variable an index
 * at 50, normal arrows): the studio's default step, +10 points at time 1, on the variable the case documents as its
 * disturbance. A case reproduces its reference mode when every one of its shape criteria passes, measured from the
 * step on. `REPRODUCED` lists the cases that do on this branch, strictly both ways, so an engine change that moves
 * one updates the list on purpose. Also run with the step's sign matched to the documented disturbance (a drop where
 * the case documents one), which is what a participant gets by typing -10.
 */
const REPRODUCED = {
  // 13/15 after B-079 (2026-12-03): accidental adversaries is drawn with success and ambition as stocks, ambition and
  // the fixes without a ceiling, and each fix helping its own party weakly and hurting the other strongly.
  // 12/15 after B-076 (2026-12-03): eroding goals is drawn with performance as a stock and a lasting pressure on it
  // (the step raises that pressure), fixes that fail with the symptom and the unintended consequence as stocks.
  // 10/15 after B-078 (2026-12-03): overshoot and collapse is drawn with the population as a stock and the // that
  // let it feel the used-up resource late. S-shaped growth still fails here: its case seeds +2, because a step of 10
  // starts the logistic a fifth of the way to its plateau, too close for an inflection.
  // 9/15 after B-073 (2026-12-03): escalation is drawn with stocks and a wish to be ahead (the step raises A's), and
  // acceleration is cut where a carrier is held. 8/15 after B-075 (2026-12-03): limits to growth is drawn with its limit arrow, and exponential growth is measured
  // only until it is held at 100. 6/15 after B-063 + B-064; 0/15 before.
  default: ['exponential-growth', 'goal-seeking', 'overshoot-and-collapse', 'oscillation', 'limits-to-growth', 'shifting-the-burden', 'eroding-goals', 'escalation', 'success-to-the-successful', 'fixes-that-fail', 'growth-and-underinvestment', 'accidental-adversaries', 'balancing-loop-with-delay'] as string[],
  signed: ['exponential-growth', 'goal-seeking', 'overshoot-and-collapse', 'oscillation', 'limits-to-growth', 'shifting-the-burden', 'eroding-goals', 'escalation', 'success-to-the-successful', 'fixes-that-fail', 'growth-and-underinvestment', 'accidental-adversaries', 'balancing-loop-with-delay'] as string[],
};

const stepFrom = (c: ReferenceCase, delta: number) => {
  const { model } = buildModel(c, 'a');
  const result = simulate(model, [{ time: STEP_TIME, factorId: c.disturbance.factorId, delta }]);
  const from = Math.round(STEP_TIME / model.meta.dt);
  const failed = c.criteria.filter((cr) => !measure(cr, result, from, model.factors, c.carriers).pass).map(criterionId);
  return failed;
};

describe('The disturbance test on every reference case, style (a)', () => {
  it('turns every flat diagram into a run that moves', () => {
    for (const c of REFERENCE_CASES) {
      const { model } = buildModel(c, 'a');
      expect(isFlatRun(model, simulate(model)), `${c.id} without a step`).toBe(true);
      expect(isFlatRun(model, simulate(model, [{ time: STEP_TIME, factorId: c.disturbance.factorId, delta: STEP_POINTS }])), c.id).toBe(false);
    }
  });

  const rows = REFERENCE_CASES.map((c) => ({
    id: c.id,
    kind: c.kind,
    default: stepFrom(c, STEP_POINTS),
    signed: stepFrom(c, Math.sign(c.disturbance.delta) * STEP_POINTS),
  }));
  const reproduced = (key: 'default' | 'signed') => rows.filter((r) => r[key].length === 0).map((r) => r.id);

  it('records which cases reproduce their reference mode with the default step', () => {
    const lines = rows.map((r) => `${r.id} (${r.kind}): +10 ${r.default.length ? `fails ${r.default.join(', ')}` : 'reproduces'}; signed ${r.signed.length ? `fails ${r.signed.join(', ')}` : 'reproduces'}`);
    console.log(
      [
        `Style (a) + step +${STEP_POINTS} at time ${STEP_TIME}: ${reproduced('default').length}/${rows.length} reproduce (signed step: ${reproduced('signed').length}/${rows.length})`,
        ...lines,
      ].join('\n'),
    );
    expect(reproduced('default')).toEqual(REPRODUCED.default);
    expect(reproduced('signed')).toEqual(REPRODUCED.signed);
  });
});
