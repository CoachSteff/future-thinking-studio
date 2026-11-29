import { describe, expect, it } from 'vitest';
import { AUX_RATE, DELAY_TIME, LOOP_CLOSURE_DELAY, STOCK_RATE } from '../engine/stockflow';
import { MODEL_RULES } from './modelRules';

describe('the documented rules', () => {
  it('state the same values for the simple choices as the engine uses', () => {
    for (const [strength, label] of [['gentle', 'Weak'], ['normal', 'Normal'], ['strong', 'Strong']] as const)
      expect(MODEL_RULES).toContain(`| ${label} | ${AUX_RATE[strength]} % | ${STOCK_RATE[strength]} % |`);
    expect(MODEL_RULES).toContain(`Short is ${DELAY_TIME.short} time units, long is ${DELAY_TIME.long}`);
    expect(MODEL_RULES).toContain(`a delay of ${LOOP_CLOSURE_DELAY} time unit`);
  });

  it('list every function the formula calculator knows', () => {
    for (const fn of ['min', 'max', 'abs', 'exp', 'ln', 'sqrt', 'round', 'if']) expect(MODEL_RULES).toContain(`\`${fn}`);
  });
});
