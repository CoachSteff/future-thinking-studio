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
  // overshoot-and-collapse: the resource is a stock, but an index cause pours its distance from the middle (B-064),
  // so once the population falls below 50 consumption refills the resource: a non-renewable stock cannot be drawn.
  'overshoot-and-collapse b population.riseThenFall',
  'overshoot-and-collapse b resource.monotone',
  'overshoot-and-collapse b resource.trend',
  'overshoot-and-collapse b sweep.strength',
  'overshoot-and-collapse b dt.shape',
  // eroding-goals (B-076)
  'eroding-goals b goal.monotone',
  'eroding-goals b sweep.strength',
  'eroding-goals b sweep.delay',
  'eroding-goals b dt.shape',
  // escalation (B-073)
  'escalation b actA.trend',
  'escalation b actB.trend',
  'escalation b actB.accelerating',
  'escalation b sweep.strength',
  'escalation b dt.shape',
  // tragedy-of-the-commons (B-077). B-065: a limit arrow stops growth but cannot deplete. Without a stock the commons
  // has no memory: A's growth starves B at once, so total activity never reaches the limit, and the gain per activity
  // returns as soon as total activity falls. The collapse needs the resource drawn as a stock that does not refill.
  'tragedy-of-the-commons b total.riseThenFall',
  'tragedy-of-the-commons b gainA.riseThenFall',
  'tragedy-of-the-commons b perUnit.trend',
  'tragedy-of-the-commons b sweep.strength',
  'tragedy-of-the-commons b sweep.delay',
  'tragedy-of-the-commons b dt.shape',
  // fixes-that-fail (B-076)
  'fixes-that-fail b symptom.dip',
  'fixes-that-fail b sweep.strength',
  'fixes-that-fail b sweep.delay',
  'fixes-that-fail b dt.shape',
  // accidental-adversaries (B-076)
  'accidental-adversaries b succA.riseThenFall',
  'accidental-adversaries b succB.riseThenFall',
  'accidental-adversaries b sweep.strength',
  'accidental-adversaries b sweep.delay',
  'accidental-adversaries b dt.shape',
  // balancing-loop-with-delay (B-076, short-delay oscillation)
  'balancing-loop-with-delay b sweep.delay',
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
