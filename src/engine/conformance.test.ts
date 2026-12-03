// @ts-expect-error The studio has no Node types; the tests run in Node.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cellKey, criterionId, failing, renderMarkdown, runConformance, STYLES, totals } from './conformance';
import { REFERENCE_CASES } from './referenceModes';

/**
 * Every cell of the conformance matrix (case, style, criterion) that fails today. The test fails on a failure
 * that is not listed here, and on a listed cell that now passes: an engine change that fixes a cell removes its
 * line, so this list only ever shrinks on purpose. Regenerate docs/conformance.md with `npm run conformance`
 * (`npm run conformance -- --failing` prints the failing cells in this format).
 */
const KNOWN_FAILING = new Set<string>([
  // exponential-growth
  'exponential-growth a population.moves',
  'exponential-growth a population.monotone',
  'exponential-growth b population.monotone',
  'exponential-growth a population.accelerating',
  'exponential-growth b population.accelerating',
  'exponential-growth a population.plateau',
  'exponential-growth b population.plateau',
  'exponential-growth a sweep.strength',
  'exponential-growth b sweep.strength',
  'exponential-growth a dt.shape',
  'exponential-growth b dt.shape',
  // goal-seeking
  'goal-seeking a state.moves',
  'goal-seeking a state.monotone',
  'goal-seeking b state.monotone',
  'goal-seeking a state.overshoot',
  'goal-seeking a state.finalNearGoal',
  'goal-seeking b state.finalNearGoal',
  'goal-seeking a state.plateau',
  'goal-seeking a sweep.strength',
  'goal-seeking b sweep.strength',
  'goal-seeking a dt.shape',
  'goal-seeking b dt.shape',
  // s-shaped-growth
  's-shaped-growth a population.moves',
  's-shaped-growth a population.monotone',
  's-shaped-growth b population.monotone',
  's-shaped-growth a population.inflection',
  's-shaped-growth b population.inflection',
  's-shaped-growth a population.plateau',
  's-shaped-growth b population.plateau',
  's-shaped-growth a sweep.strength',
  's-shaped-growth b sweep.strength',
  's-shaped-growth a dt.shape',
  's-shaped-growth b dt.shape',
  // overshoot-and-collapse
  'overshoot-and-collapse a population.riseThenFall',
  'overshoot-and-collapse a resource.monotone',
  'overshoot-and-collapse b resource.monotone',
  'overshoot-and-collapse a resource.trend',
  'overshoot-and-collapse a sweep.strength',
  'overshoot-and-collapse b sweep.strength',
  'overshoot-and-collapse a dt.shape',
  'overshoot-and-collapse b dt.shape',
  // oscillation
  'oscillation a state.moves',
  'oscillation a state.turningPoints',
  'oscillation a state.overshoot',
  'oscillation b state.overshoot',
  'oscillation a sweep.strength',
  'oscillation b sweep.strength',
  'oscillation a sweep.delay',
  'oscillation b sweep.delay',
  'oscillation a dt.shape',
  'oscillation b dt.shape',
  // limits-to-growth
  'limits-to-growth a performance.moves',
  'limits-to-growth a performance.monotone',
  'limits-to-growth b performance.monotone',
  'limits-to-growth a performance.inflection',
  'limits-to-growth b performance.inflection',
  'limits-to-growth a performance.plateau',
  'limits-to-growth b performance.plateau',
  'limits-to-growth a sweep.strength',
  'limits-to-growth b sweep.strength',
  'limits-to-growth a sweep.delay',
  'limits-to-growth b sweep.delay',
  'limits-to-growth a dt.shape',
  'limits-to-growth b dt.shape',
  // shifting-the-burden
  'shifting-the-burden a symptom.dip',
  'shifting-the-burden b symptom.dip',
  'shifting-the-burden a side.trend',
  'shifting-the-burden b side.trend',
  'shifting-the-burden a fundamental.trend',
  'shifting-the-burden b fundamental.trend',
  'shifting-the-burden a sweep.strength',
  'shifting-the-burden b sweep.strength',
  'shifting-the-burden a sweep.delay',
  'shifting-the-burden b sweep.delay',
  'shifting-the-burden a dt.shape',
  'shifting-the-burden b dt.shape',
  // eroding-goals
  'eroding-goals a goal.trend',
  'eroding-goals b goal.trend',
  'eroding-goals a goal.monotone',
  'eroding-goals b goal.monotone',
  'eroding-goals a state.endsBelow',
  'eroding-goals b state.endsBelow',
  'eroding-goals a sweep.strength',
  'eroding-goals b sweep.strength',
  'eroding-goals a sweep.delay',
  'eroding-goals b sweep.delay',
  'eroding-goals a dt.shape',
  'eroding-goals b dt.shape',
  // escalation
  'escalation a actA.trend',
  'escalation b actA.trend',
  'escalation a actB.trend',
  'escalation b actB.trend',
  'escalation a actB.monotone',
  'escalation b actB.monotone',
  'escalation a actB.accelerating',
  'escalation b actB.accelerating',
  'escalation a sweep.strength',
  'escalation b sweep.strength',
  'escalation a dt.shape',
  'escalation b dt.shape',
  // success-to-the-successful
  'success-to-the-successful a succA.trend',
  'success-to-the-successful a succB.trend',
  'success-to-the-successful a succA.monotone',
  'success-to-the-successful b succA.monotone',
  'success-to-the-successful a succB.monotone',
  'success-to-the-successful a sweep.strength',
  'success-to-the-successful b sweep.strength',
  'success-to-the-successful a dt.shape',
  'success-to-the-successful b dt.shape',
  // tragedy-of-the-commons
  'tragedy-of-the-commons a total.riseThenFall',
  'tragedy-of-the-commons a gainA.riseThenFall',
  'tragedy-of-the-commons b gainA.riseThenFall',
  'tragedy-of-the-commons a perUnit.trend',
  'tragedy-of-the-commons b perUnit.trend',
  'tragedy-of-the-commons a sweep.strength',
  'tragedy-of-the-commons b sweep.strength',
  'tragedy-of-the-commons a sweep.delay',
  'tragedy-of-the-commons b sweep.delay',
  'tragedy-of-the-commons a dt.shape',
  'tragedy-of-the-commons b dt.shape',
  // fixes-that-fail
  'fixes-that-fail a symptom.dip',
  'fixes-that-fail b symptom.dip',
  'fixes-that-fail a symptom.turningPoints',
  'fixes-that-fail a sweep.strength',
  'fixes-that-fail b sweep.strength',
  'fixes-that-fail a sweep.delay',
  'fixes-that-fail b sweep.delay',
  'fixes-that-fail a dt.shape',
  'fixes-that-fail b dt.shape',
  // growth-and-underinvestment
  'growth-and-underinvestment a demand.trend',
  'growth-and-underinvestment a demand.stalls',
  'growth-and-underinvestment b demand.stalls',
  'growth-and-underinvestment a performance.trend',
  'growth-and-underinvestment a capacity.trend',
  'growth-and-underinvestment a sweep.strength',
  'growth-and-underinvestment b sweep.strength',
  'growth-and-underinvestment a sweep.delay',
  'growth-and-underinvestment b sweep.delay',
  'growth-and-underinvestment a dt.shape',
  'growth-and-underinvestment b dt.shape',
  // accidental-adversaries
  'accidental-adversaries a succA.riseThenFall',
  'accidental-adversaries b succA.riseThenFall',
  'accidental-adversaries a succB.riseThenFall',
  'accidental-adversaries b succB.riseThenFall',
  'accidental-adversaries a sweep.strength',
  'accidental-adversaries b sweep.strength',
  'accidental-adversaries a sweep.delay',
  'accidental-adversaries b sweep.delay',
  'accidental-adversaries a dt.shape',
  'accidental-adversaries b dt.shape',
  // balancing-loop-with-delay
  'balancing-loop-with-delay a state.moves',
  'balancing-loop-with-delay a state.overshoot',
  'balancing-loop-with-delay b state.overshoot',
  'balancing-loop-with-delay a state.turningPoints',
  'balancing-loop-with-delay a state.finalNearGoal',
  'balancing-loop-with-delay b state.finalNearGoal',
  'balancing-loop-with-delay a sweep.strength',
  'balancing-loop-with-delay b sweep.strength',
  'balancing-loop-with-delay a sweep.delay',
  'balancing-loop-with-delay b sweep.delay',
  'balancing-loop-with-delay a dt.shape',
  'balancing-loop-with-delay b dt.shape',
]);

const results = runConformance();

describe('the reference cases', () => {
  it('cover the five basic modes and the ten archetypes, each with a source and measurable criteria', () => {
    expect(REFERENCE_CASES.filter((c) => c.kind === 'mode')).toHaveLength(5);
    expect(REFERENCE_CASES.filter((c) => c.kind === 'archetype')).toHaveLength(10);
    expect(new Set(REFERENCE_CASES.map((c) => c.archetype).filter(Boolean)).size).toBe(10);
    for (const c of REFERENCE_CASES) {
      expect(c.source, c.id).toMatch(/Senge|Sterman|Kim/);
      expect(c.criteria.length, c.id).toBeGreaterThan(0);
      const ids = c.criteria.map(criterionId);
      expect(new Set(ids).size, c.id).toBe(ids.length);
      const names = new Set(c.cld.variables.map((v) => v.id));
      for (const cr of c.criteria) expect(names.has(cr.variable), `${c.id} ${cr.variable}`).toBe(true);
      for (const id of c.carriers) expect(names.has(id), `${c.id} ${id}`).toBe(true);
      expect(names.has(c.disturbance.factorId), c.id).toBe(true);
    }
  });

  it('draw a gap as goal minus actual: goal -> gap is S, actual -> gap is O', () => {
    for (const c of REFERENCE_CASES)
      for (const [from, to, sign] of c.cld.links) {
        if (to !== 'gap') continue;
        expect(sign, `${c.id} ${from} -> gap`).toBe(from === 'goal' ? 'S' : 'O');
      }
  });
});

describe('the conformance matrix', () => {
  for (const { case: c, rows } of results)
    for (const style of STYLES)
      it(`${c.id} (${style}) fails only where KNOWN_FAILING says`, () => {
        const surprises: string[] = [];
        for (const row of rows) {
          const cell = row.cells[style];
          if (!cell) continue;
          const key = cellKey(c.id, style, row.criterion);
          if (!cell.pass && !KNOWN_FAILING.has(key)) surprises.push(`new failure: '${key}' (${cell.value})`);
          if (cell.pass && KNOWN_FAILING.has(key)) surprises.push(`now passes, remove from KNOWN_FAILING: '${key}' (${cell.value})`);
        }
        expect(surprises).toEqual([]);
      });

  it('lists only cells that exist in KNOWN_FAILING', () => {
    const cells = new Set(results.flatMap(({ rows }) => rows.flatMap((row) => STYLES.filter((s) => row.cells[s]).map((s) => cellKey(row.caseId, s, row.criterion)))));
    expect([...KNOWN_FAILING].filter((key) => !cells.has(key))).toEqual([]);
    expect(failing(results).length).toBe(KNOWN_FAILING.size);
  });

  it('matches docs/conformance.md, so the committed matrix and its totals are the ones this test checks', () => {
    const doc = readFileSync(new URL('../../docs/conformance.md', import.meta.url), 'utf8');
    expect(doc, 'run `npm run conformance` to update docs/conformance.md').toBe(renderMarkdown(results));
    const t = totals(results);
    for (const s of STYLES) expect(doc).toContain(`| (${s}) | ${t[s].pass} | ${t[s].total} |`);
  });
});
