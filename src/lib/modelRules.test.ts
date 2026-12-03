import { describe, expect, it } from 'vitest';
import { AUX_RATE, DELAY_TIME, INDEX_MIDDLE, INDEX_TOP, LEVEL_RATE, LEVEL_TIME, LOOP_CLOSURE_DELAY, STOCK_RATE } from '../engine/stockflow';
import { MODEL_RULES } from './modelRules';

describe('the documented rules', () => {
  it('state the same values for the simple choices as the engine uses', () => {
    for (const [strength, label] of [['gentle', 'Weak'], ['normal', 'Normal'], ['strong', 'Strong']] as const)
      expect(MODEL_RULES).toContain(`| ${label} | ${LEVEL_RATE[strength]} % | ${AUX_RATE[strength]} % | ${STOCK_RATE[strength]} % |`);
    expect(MODEL_RULES).toContain(`Short is ${DELAY_TIME.short} time units, long is ${DELAY_TIME.long}`);
    expect(MODEL_RULES).toContain(`a delay of ${LOOP_CLOSURE_DELAY} time unit`);
    expect(MODEL_RULES).toContain(`(cause − cause's middle)) / ${LEVEL_TIME}`);
    expect(MODEL_RULES).toContain(`divided by ${LEVEL_TIME}`);
    expect(MODEL_RULES).toContain(`with ${INDEX_MIDDLE} in the middle`);
    expect(MODEL_RULES).toContain(`cannot go above ${INDEX_TOP}`);
  });

  it('list every function the formula calculator knows', () => {
    for (const fn of ['min', 'max', 'abs', 'exp', 'ln', 'sqrt', 'round', 'if']) expect(MODEL_RULES).toContain(`\`${fn}`);
  });
});
