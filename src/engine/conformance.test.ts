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
  // s-shaped-growth: the limit arrow brakes growth into a plateau, but crowding starts at the middle of its index,
  // so the brake bites from the first step and growth never speeds up first: no inflection.
  's-shaped-growth b population.inflection',
  's-shaped-growth b sweep.strength',
  's-shaped-growth b dt.shape',
  // overshoot-and-collapse: consumption fills a used-up stock left by a limit arrow (B-077), so the resource only
  // declines, but the instant crowding loop (population -> adequacy O) pulls the population down from the first step:
  // it falls without peaking first (peak at 0.00), and the resource ends only 8% lower.
  'overshoot-and-collapse b population.riseThenFall',
  'overshoot-and-collapse b resource.trend',
  'overshoot-and-collapse b sweep.strength',
  'overshoot-and-collapse b dt.shape',
  // eroding-goals (B-076): the goal falls, then rises back by about a third of its fall. The pressure loop has no
  // delay and closes the gap first, so the delayed corrective action carries the state past the lowered goal and
  // the gap turns negative. With accumulating state and a // the corrective loop is second order and underdamped
  // at every strength and delay of the sweeps, so no symmetric linear rule keeps the gap from changing sign; marking
  // goal and state as stocks fails the same way. The textbook drift needs a ratchet (the goal is lowered, never
  // raised) or a lasting pressure on performance, as the expert version has (max(0, gap), wear).
  'eroding-goals b goal.monotone',
  'eroding-goals b sweep.strength',
  'eroding-goals b sweep.delay',
  'eroding-goals b dt.shape',
  // fixes-that-fail (B-076): the symptom dips, then returns exactly to its flare (back 100%, needs 105%). The fix
  // accumulates and the consequence follows it; both reach 100 and their equal arrows cancel on the symptom. With
  // "Problem symptom" and "Unintended consequence" marked as stocks, the diagram passes every criterion in every
  // sweep (back 143-270%). An accumulator rule that picks the symptom passes the base run but not gentle arrows,
  // and costs shifting-the-burden its strength sweep.
  'fixes-that-fail b symptom.dip',
  'fixes-that-fail b sweep.strength',
  'fixes-that-fail b sweep.delay',
  'fixes-that-fail b dt.shape',
  // accidental-adversaries (B-076): both successes only rise. Read with each fix counted the other way round, every
  // arrow of this diagram is reinforcing (success lowers the own fix, which lowers the harm to the other), so the
  // model is cooperative: a push up can only move every variable up, whatever the delays, strengths or clamps. A
  // rise and fall needs a variable that turns the fix on as success grows, such as the expert version's ambition.
  'accidental-adversaries b succA.riseThenFall',
  'accidental-adversaries b succB.riseThenFall',
  'accidental-adversaries b sweep.strength',
  'accidental-adversaries b sweep.delay',
  'accidental-adversaries b dt.shape',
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
  const scored = results.filter((x) => x.case.scored !== false);
  for (const { case: c, rows } of scored)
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
    const cells = new Set(scored.flatMap(({ rows }) => rows.flatMap((row) => STYLES.filter((s) => row.cells[s]).map((s) => cellKey(row.caseId, s, row.criterion)))));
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
