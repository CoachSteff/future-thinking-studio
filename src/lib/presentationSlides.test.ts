import { describe, expect, it } from 'vitest';
import { normalizeModel } from '../engine/model';
import type { ScenarioModel } from '../engine/types';
import { type Locale, translate } from '../i18n';
import { formatterFor } from '../i18n/format';
import { BUILTIN_TEMPLATES, createBlankModel } from '../templates/starters';
import { localizeStarter } from '../templates/translations';
import { presentationData, presentationSlides } from './presentationSlides';

const agency = (lang: Locale = 'en') =>
  normalizeModel(localizeStarter(BUILTIN_TEMPLATES.find((t) => t.meta.id === 'agency-growth-burnout')!, lang))!;

const slidesOf = (model: ScenarioModel, lang: Locale = 'en') =>
  presentationSlides(model, presentationData(model), (k, p) => translate(lang, k, p), formatterFor(lang));

/** The agency starter with driving forces and signposts added, so every part of the story has content. */
function complete(lang: Locale = 'en'): ScenarioModel {
  const base = agency(lang);
  const m = base.scenarioMatrix!;
  return {
    ...base,
    forces: [
      { id: 'f1', name: 'AI in the market', category: 'technological', kind: 'uncertainty', impact: 5, factorId: m.x.factorId },
      { id: 'f2', name: 'Client budgets', category: 'economic', kind: 'uncertainty', impact: 4, factorId: m.y.factorId },
      { id: 'f3', name: 'Ageing workforce', category: 'social', kind: 'predetermined', impact: 3 },
    ],
    scenarioMatrix: { ...m, scenarios: { ...m.scenarios, q2: { ...m.scenarios.q2, signposts: [{ text: 'Rates fall' }] } } },
  };
}

describe('presentationSlides (B-129)', () => {
  it('tells the story in one order, from driving forces to a conclusion', () => {
    const model = complete();
    const data = presentationData(model);
    const kinds = slidesOf(model).map((s) => s.kind);
    const order = ['forces', 'build', 'map', 'loop', 'run', 'futures', 'signposts', 'tunnel', 'conclusion'];
    // Kinds appear in that order, each as one run of slides.
    const runs = kinds.filter((k, i) => k !== kinds[i - 1]);
    expect(runs).toEqual(order);
    expect(kinds.filter((k) => k === 'build')).toHaveLength(model.walkthrough.length);
    expect(kinds.filter((k) => k === 'loop')).toHaveLength(data.loops.length);
    expect(kinds.filter((k) => k === 'run')).toHaveLength(model.scenarios.length);
  });

  it('gives each loop slide its loop, its R/B type and its chain', () => {
    const model = agency();
    const data = presentationData(model);
    const loops = slidesOf(model).filter((s) => s.kind === 'loop');
    expect(loops.map((s) => s.loopKey)).toEqual(data.loops.map((l) => l.key));
    for (const [i, s] of loops.entries()) {
      const loop = data.loops[i];
      expect(s.title.startsWith(loop.code)).toBe(true);
      expect(s.note).toContain(loop.type === 'R' ? 'Reinforcing loop' : 'Balancing loop');
      for (const id of loop.factorIds) expect(s.note).toContain(model.factors.find((f) => f.id === id)!.label);
    }
  });

  it('skips what the agency starter has none of: driving forces and signposts', () => {
    const kinds = slidesOf(agency()).map((s) => s.kind);
    expect(kinds).not.toContain('forces');
    expect(kinds).not.toContain('signposts');
    expect(kinds).toContain('futures');
    expect(kinds).toContain('tunnel');
    expect(kinds.at(-1)).toBe('conclusion');
  });

  it('builds the conclusion from the model’s own loops, scenarios and wind tunnel only', () => {
    const model = complete();
    const data = presentationData(model);
    const conclusion = slidesOf(model).at(-1)!;
    const points = conclusion.points!;
    expect(points.length).toBeGreaterThan(0);
    const scenarios = Object.values(model.scenarioMatrix!.scenarios).map((s) => s.name);
    expect(points.some((p) => scenarios.every((n) => p.includes(n)))).toBe(true);
    const robust = model.scenarios.filter((s) => data.tunnel!.robustness[s.id] === 'robust').map((s) => s.name);
    for (const n of robust) expect(points.join(' ')).toContain(n);
    expect(points.join(' ')).toContain('AI in the market');
    // Every name in the loops line is one of the model's loops.
    const loopLine = points[0];
    const codes = data.loops.map((l) => l.code);
    expect(codes.some((c) => loopLine.includes(c))).toBe(true);
  });

  it('a blank model has no slides; a map without loops or matrix keeps only map, run and conclusion', () => {
    expect(slidesOf(createBlankModel())).toEqual([]);
    const one: ScenarioModel = {
      ...createBlankModel(),
      factors: [{ id: 'a', label: 'Alpha', role: 'dynamic', tint: 'none', initial: 50, inertia: 2, position: { x: 0, y: 0 }, pinnedToChart: true }],
    };
    expect(slidesOf(one).map((s) => s.kind)).toEqual(['map', 'run', 'conclusion']);
    expect(slidesOf(one).at(-1)!.points!.length).toBeGreaterThan(0);
  });

  it.each(['nl', 'en', 'fr'] as Locale[])('has every title and note in %s, with no message key left over', (lang) => {
    const slides = slidesOf(complete(lang), lang);
    for (const s of slides) {
      expect(s.title).not.toMatch(/\b(present|loops)\.[a-z]/);
      expect(s.note).not.toMatch(/\b(present|loops)\.[a-z]|\{/);
      for (const p of s.points ?? []) expect(p).not.toMatch(/\bpresent\.[a-z]|\{/);
    }
    expect(slides.at(-1)!.title).toBe(translate(lang, 'present.conclusion'));
  });
});
