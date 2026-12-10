import { describe, expect, it } from 'vitest';
import { LOCALES, type Locale, translate } from '../i18n';
import { formatterFor } from '../i18n/format';
import { en, fr, nl } from '../i18n/messages';
import { QUADRANTS, type ScenarioModel } from '../engine/types';
import { AGENCY, starterById } from '../templates/byId';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { presentationData, presentationSlides } from './presentationSlides';
import { clock, MIN_SCENE_SECONDS, sceneSeconds, scriptScenes, videoScript, wordCount, WORDS_PER_MINUTE } from './videoScript';

const IDS = BUILTIN_TEMPLATES.map((m) => m.meta.id);
const CATALOGUE = { en, nl, fr };

function build(model: ScenarioModel, locale: Locale = 'en') {
  const t = (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]) => translate(locale, key, params);
  const fmt = formatterFor(locale);
  const data = presentationData(model);
  const slides = presentationSlides(model, data, t, fmt);
  const ctx = { data, t, fmt };
  return { slides, data, scenes: scriptScenes(slides, model, ctx), md: videoScript(slides, model, ctx) };
}

/** A starter with driving forces and signposts too, so every kind of slide is in the script. */
function full(): ScenarioModel {
  const m = structuredClone(starterById(AGENCY));
  const f = m.factors[0];
  m.forces = [
    { id: 'df1', name: 'Remote work norms', category: 'social', kind: 'uncertainty', impact: 5 },
    { id: 'df2', name: 'Ageing workforce', category: 'social', kind: 'predetermined', impact: 3 },
  ];
  if (m.scenarioMatrix) {
    m.scenarioMatrix.scenarios[QUADRANTS[0]].signposts = [{ text: 'Clients ask for retainers', factorId: f.id, direction: 'above', threshold: 2 }];
  }
  return m;
}

/** The model's own words: everything a script may quote from it. */
function modelStrings(m: ScenarioModel, loops: { code: string; label?: string }[]): string[] {
  const s: string[] = [m.meta.title];
  for (const f of m.factors) s.push(f.label, f.unit ?? '');
  for (const l of loops) s.push(l.code, l.label ?? '');
  for (const x of m.scenarios) s.push(x.name, x.description ?? '');
  for (const w of m.walkthrough) s.push(w.title, w.note);
  for (const d of m.forces ?? []) s.push(d.name);
  const mx = m.scenarioMatrix;
  if (mx) {
    s.push(mx.x.lowLabel, mx.x.highLabel, mx.y.lowLabel, mx.y.highLabel);
    for (const q of QUADRANTS) {
      s.push(mx.scenarios[q].name, mx.scenarios[q].narrative);
      for (const p of mx.scenarios[q].signposts ?? []) s.push(p.text);
    }
  }
  return s.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

const words = (text: string) => text.toLowerCase().match(/[\p{L}][\p{L}’'-]*/gu) ?? [];

describe('video script', () => {
  it('times each scene from its narration, with a floor, and the total is their sum', () => {
    expect(WORDS_PER_MINUTE).toBe(140);
    expect(MIN_SCENE_SECONDS).toBe(6);
    expect(sceneSeconds('One two.')).toBe(MIN_SCENE_SECONDS);
    expect(sceneSeconds(Array(140).fill('word').join(' '))).toBe(60);
    expect(sceneSeconds(Array(141).fill('word').join(' '))).toBe(61);
    expect(wordCount('A → B → A.')).toBe(3);
    const { scenes, md } = build(full());
    for (const s of scenes) expect(s.seconds).toBe(Math.max(MIN_SCENE_SECONDS, Math.ceil((wordCount(s.narration) * 60) / WORDS_PER_MINUTE)));
    const shown = [...md.matchAll(/^\*\*Duration:\*\* (\d+):(\d\d)$/gm)].map((x) => Number(x[1]) * 60 + Number(x[2]));
    expect(shown).toEqual(scenes.map((s) => s.seconds));
    const total = scenes.reduce((a, s) => a + s.seconds, 0);
    expect(md).toContain(`**Total running time:** ${clock(total)} (${scenes.length} scenes)`);
    expect(shown.reduce((a, b) => a + b, 0)).toBe(total);
  });

  it('has a title, the running time at the top, one scene per slide and the credit at the end', () => {
    const model = full();
    const { slides, md } = build(model);
    const lines = md.split('\n');
    expect(lines[0]).toBe(`# ${model.meta.title}: video script`);
    expect(lines.findIndex((l) => l.startsWith('**Total running time:**'))).toBeLessThan(lines.findIndex((l) => l.startsWith('## ')));
    const kinds = new Set(slides.map((s) => s.kind));
    expect([...kinds].sort()).toEqual(['build', 'conclusion', 'forces', 'futures', 'loop', 'map', 'run', 'signposts', 'tunnel'].sort());
    const heads = md.match(/^## Scene \d+: .+$/gm) ?? [];
    expect(heads).toEqual(slides.map((s, i) => `## Scene ${i + 1}: ${s.title}`));
    for (const block of md.split(/^## /m).slice(1)) {
      expect(block).toMatch(/^\*\*On screen:\*\* \S/m);
      expect(block).toMatch(/^\*\*Narration:\*\* \S/m);
      expect(block).toMatch(/^\*\*Duration:\*\* \d+:\d\d$/m);
    }
    expect(md.trimEnd().endsWith(translate('en', 'present.credit'))).toBe(true);
  });

  it('speaks a loop in words, not arrows, and tells each scenario its own story', () => {
    const model = full();
    const { scenes, slides, data } = build(model);
    slides.forEach((s, i) => {
      if (s.kind !== 'loop') return;
      const loop = data.loops.find((l) => l.key === s.loopKey)!;
      expect(scenes[i].narration).not.toContain('→');
      const explain = translate('en', `loops.type.${loop.type}.explain` as never);
      const first = slides.findIndex((x) => x.kind === 'loop' && data.loops.find((l) => l.key === x.loopKey)!.type === loop.type);
      expect(scenes[i].narration.includes(explain)).toBe(i === first);
      for (const id of loop.factorIds) expect(scenes[i].narration).toContain(model.factors.find((f) => f.id === id)!.label);
    });
    const futures = scenes[slides.findIndex((s) => s.kind === 'futures')];
    for (const q of QUADRANTS) expect(futures.narration).toContain(model.scenarioMatrix!.scenarios[q].narrative.trim().slice(0, 40));
  });

  it.each(LOCALES)('follows the studio language (%s)', (locale) => {
    const { md, slides } = build(full(), locale);
    const t = (k: Parameters<typeof translate>[1], p?: Parameters<typeof translate>[2]) => translate(locale, k, p);
    expect(md).toContain(`**${t('script.total')}**`);
    expect(md).toContain(`**${t('script.onScreen')}**`);
    expect(md).toContain(`**${t('script.narration')}**`);
    expect(md).toContain(`**${t('script.duration')}**`);
    expect(md).toContain(`## ${t('script.scene', { n: slides.length, title: slides.at(-1)!.title })}`);
    expect(md.trimEnd().endsWith(t('present.credit'))).toBe(true);
  });

  describe.each(IDS)('starter %s', (id) => {
    it.each(LOCALES)('has one scene per slide and invents nothing (%s)', (locale) => {
      const model = starterById(id);
      const { slides, scenes, data, md } = build(model, locale);
      expect(scenes.length).toBe(slides.length);
      expect((md.match(/^## /gm) ?? []).length).toBe(slides.length);

      // Loop codes named in the script are the model's own loops.
      const codes = new Set(data.loops.map((l) => l.code));
      for (const s of scenes) for (const c of `${s.onScreen} ${s.narration}`.match(/\b[RB]\d+\b/g) ?? []) expect(codes).toContain(c);

      // Take out the model's own words and the numbers: what is left must all be words of the interface catalogue,
      // so no variable, loop or scenario name (or any other fact) can have been made up.
      const vocabulary = new Set(Object.values(CATALOGUE[locale]).flatMap(words));
      const own = modelStrings(model, data.loops).sort((a, b) => b.length - a.length);
      for (const s of scenes) {
        let rest = `${s.title} ${s.onScreen} ${s.narration}`;
        for (const x of own) rest = rest.split(x).join(' ');
        rest = rest.replace(/\bQ[1-4]\b/g, ' ');
        const unknown = words(rest).filter((w) => !vocabulary.has(w));
        expect(unknown, `${id} ${locale}: ${rest}`).toEqual([]);
      }
    });
  });
});
