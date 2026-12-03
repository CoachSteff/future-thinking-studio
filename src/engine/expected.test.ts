import { describe, expect, it } from 'vitest';
import { en, fr, nl } from '../i18n/messages';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { buildModel, simulate } from './conformance';
import { engineFor } from './engine';
import { ARCHETYPE_SHAPE, CASE_CARRIERS, carrierCriteria, carrierOf, expectedFor, referenceCurve } from './expected';
import { isFlatRun } from './flat';
import { REFERENCE_CASES, type ReferenceCase } from './referenceModes';
import { classifyShape } from './shape';
import type { ArchetypeType } from './types';

const ARCHETYPE_CASES = REFERENCE_CASES.filter((c) => c.archetype);
const TYPES = Object.keys(ARCHETYPE_SHAPE) as ArchetypeType[];

/** The case as a studio model in a style, with its run and the archetype the studio finds in it. */
function detect(c: ReferenceCase, style: 'a' | 'b', cld = c.cld) {
  const { model, nudges } = buildModel({ ...c, cld }, style);
  const engine = engineFor(model);
  const loops = engine.loops(model);
  const archetype = engine.archetypes(model, loops).find((a) => a.type === c.archetype);
  const result = simulate(model, nudges);
  const from = nudges[0] ? Math.round(nudges[0].time / model.meta.dt) : 0;
  return { model, loops, archetype, result, flat: isFlatRun(model, result), from };
}

describe('the expected archetype curve', () => {
  it('covers all ten archetypes, each with criteria from its reference case', () => {
    expect(ARCHETYPE_CASES.map((c) => c.archetype).sort()).toEqual([...TYPES].sort());
    for (const type of TYPES) expect(carrierCriteria(type, 'x').length, type).toBeGreaterThan(0);
  });

  it.each(ARCHETYPE_CASES.map((c) => [c.id, c] as const))('finds the carrier of %s from the roles the detection fills', (_, c) => {
    for (const style of ['a', 'b'] as const) {
      const { model, loops, archetype } = detect(c, style);
      expect(archetype, `${style}: detected`).toBeDefined();
      const id = carrierOf(model, loops, archetype!);
      expect(CASE_CARRIERS[c.archetype!], `${style}: ${id}`).toContain(id);
      expect(c.carriers).toContain(id);
    }
  });

  it('finds the activity in the figure-eight drawing of escalation', () => {
    const c = REFERENCE_CASES.find((x) => x.id === 'escalation')!;
    const { model, loops, archetype } = detect(c, 'a', c.linearOnly!.cld);
    expect(['actA', 'actB']).toContain(carrierOf(model, loops, archetype!));
  });

  it.each(ARCHETYPE_CASES.map((c) => [c.id, c] as const))('says the run of %s with its disturbance follows the curve', (_, c) => {
    const { model, loops, archetype, result, flat, from } = detect(c, 'b');
    const e = expectedFor(model, loops, archetype!, result, flat, from)!;
    expect(e.shape).toBe(ARCHETYPE_SHAPE[c.archetype!]);
    expect(e.verdict, `${e.factorId}: ${e.actual}`).toBe('match');
    expect(e.why).toBeUndefined();
  });

  it('says nothing moves in a diagram at rest', () => {
    for (const c of ARCHETYPE_CASES) {
      const { model, loops, archetype, result, flat } = detect(c, 'a');
      const e = expectedFor(model, loops, archetype!, result, flat)!;
      expect(e.verdict, c.id).not.toBe('match');
      expect(e.why, c.id).toEqual({ kind: 'flat' });
    }
  });

  it('draws each textbook curve in the shape it names', () => {
    for (const type of TYPES) {
      const shape = classifyShape(referenceCurve(type, 0.5).map(([, v]) => v));
      expect(shape, type).toBe(ARCHETYPE_SHAPE[type]);
    }
  });

  it('names the loop that makes a starter differ, from loop dominance', () => {
    // The agency's limit has a delay, so its clients overshoot instead of levelling off (B-070, its named variant).
    const m = BUILTIN_TEMPLATES.find((x) => x.meta.id === 'agency-growth-burnout')!;
    const engine = engineFor(m);
    const loops = engine.loops(m);
    const a = engine.archetypes(m, loops).find((x) => x.type === 'limits-to-growth')!;
    const e = expectedFor(m, loops, a, engine.run(m, { loops }))!;
    expect(e.verdict).not.toBe('match');
    expect(e.why).toMatchObject({ kind: 'overshoot', turn: a.roles.b });
  });

  it('says when the limit takes over before the growth has sped up', () => {
    // The consultancy shows the levelling-off half of the S-curve (B-070).
    const m = BUILTIN_TEMPLATES.find((x) => x.meta.id === 'consultancy-2x2-windtunnel')!;
    const engine = engineFor(m);
    const loops = engine.loops(m);
    const a = engine.archetypes(m, loops).find((x) => x.type === 'limits-to-growth')!;
    const e = expectedFor(m, loops, a, engine.run(m, { loops }))!;
    expect(e.verdict).toBe('direction');
    expect(e.why).toMatchObject({ kind: 'early', turn: a.roles.b });
  });

  it('finds a carrier for every archetype a starter shows', () => {
    for (const m of BUILTIN_TEMPLATES) {
      const engine = engineFor(m);
      const loops = engine.loops(m);
      const result = engine.run(m, { loops });
      for (const a of engine.archetypes(m, loops)) expect(expectedFor(m, loops, a, result), `${m.meta.id} ${a.type}`).toBeDefined();
    }
  });

  it('has its sentences in Dutch, English and French', () => {
    for (const cat of [nl, en, fr] as Array<Record<string, string>>)
      for (const type of TYPES) {
        expect(cat[`run.expected.${type}`], type).toBeTruthy();
        expect(cat[`run.expected.turn.${type}`], type).toBeTruthy();
      }
  });
});
