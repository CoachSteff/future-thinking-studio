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
  // accidental-adversaries (B-076): both successes only rise. Read with each fix counted the other way round, every
  // arrow of this diagram is reinforcing (success lowers the own fix, which lowers the harm to the other), so the
  // model is cooperative: a push up can only move every variable up, whatever the delays, strengths or clamps.
  // Attempt 2 drew each party's ambition as the expert does (success -> ambition, a stock; ambition -> own fix): still
  // falls back 0% at every strength, with or without success as a stock. On the 0-100 index, ambition and success
  // meet at 100, so the fix (ambition against success) switches off again, and with equal arrows the harm to the
  // other can never outweigh the help. Even a strong harm arrow with the fix driven by ambition alone passes only at
  // normal strength. It needs ambition that can outrun success (a unit or no ceiling) and a harm arrow stronger than
  // the help, as in the expert version (rate 150 against 50).
  // B-079: with per-arrow strengths (help Weak, harm Strong), success and ambition as stocks and ambition without a
  // ceiling, the clamped sweep leaves harm minus help at most equal to the partnership once every index sits at 100
  // (strong), and too slow to turn inside 60 months (gentle). Of ~90k drawable variants only a rise of 2-3 points
  // before the collapse passes every run, with no // on the harm: a dip, not the textbook rise (notes/b079).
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
