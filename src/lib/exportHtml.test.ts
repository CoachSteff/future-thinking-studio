// @ts-expect-error The project has no Node types; vm compiles the player without running it.
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { normalizeModel } from '../engine/model';
import type { ScenarioModel } from '../engine/types';
import { type Locale, translate } from '../i18n';
import { formatterFor } from '../i18n/format';
import { AGENCY, starterById } from '../templates/byId';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { localizeStarter } from '../templates/translations';
import { presentationHtml, STUDIO_URL } from './exportHtml';
import { presentationData, presentationSlides } from './presentationSlides';
import { timeReading } from './timeReading';

const LANGS: Locale[] = ['en', 'nl', 'fr'];
const IDS = BUILTIN_TEMPLATES.map((s) => s.meta.id);
const starter = (id: string, lang: Locale) => normalizeModel(localizeStarter(starterById(id), lang))!;

function build(model: ScenarioModel, lang: Locale) {
  const t = (k: Parameters<typeof translate>[1], p?: Parameters<typeof translate>[2]) => translate(lang, k, p);
  const fmt = formatterFor(lang);
  const data = presentationData(model);
  const slides = presentationSlides(model, data, t, fmt);
  return { data, slides, html: presentationHtml(model, slides, { data, t, fmt, locale: lang }) };
}

/** The agency starter with driving forces and signposts, so every kind of slide is in it. */
function complete(lang: Locale): ScenarioModel {
  const base = starter(AGENCY, lang);
  const m = base.scenarioMatrix!;
  return {
    ...base,
    forces: [
      { id: 'f1', name: 'AI in the market', category: 'technological', kind: 'uncertainty', impact: 5, factorId: m.x.factorId },
      { id: 'f2', name: 'Ageing workforce', category: 'social', kind: 'predetermined', impact: 3 },
    ],
    scenarioMatrix: { ...m, scenarios: { ...m.scenarios, q2: { ...m.scenarios.q2, signposts: [{ text: 'Rates fall' }] } } },
  };
}

const json = (html: string, id: string) => JSON.parse(html.match(new RegExp(`<script type="application/json" id="${id}">([^<]*)</script>`))![1]);
const player = (html: string) => html.match(/<script>([\s\S]*?)<\/script>/)![1];

describe('presentation as one HTML file (B-135)', () => {
  it('loads nothing from anywhere, for every starter in every language', () => {
    for (const id of IDS)
      for (const lang of LANGS) {
        const { html } = build(starter(id, lang), lang);
        const where = `${id} ${lang}`;
        expect(html, where).not.toMatch(/<link\b/i);
        expect(html, where).not.toMatch(/<(img|iframe|object|embed|video|audio|source|use|image)\b/i);
        expect(html, where).not.toMatch(/\s(src|srcset|xlink:href|action|poster)\s*=/i);
        expect(html, where).not.toMatch(/url\s*\(/i);
        expect(html, where).not.toMatch(/@import|@font-face/i);
        expect(html, where).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|import\s*\(|new\s+Worker|sendBeacon|WebSocket|EventSource/);
        // One link, the credit's, to the studio; it loads nothing.
        expect(html.match(/\shref\s*=\s*"[^"]*"/g), where).toEqual([` href="${STUDIO_URL}"`]);
        // Every address in the file is the SVG namespace or that link.
        const addresses = new Set(html.match(/https?:\/\/[^\s"'<>)]+/g));
        for (const a of addresses) expect(['http://www.w3.org/2000/svg', STUDIO_URL], `${where}: ${a}`).toContain(a);
      }
  });

  it('pages through the same slides as the Presentation, with the credit on screen throughout', () => {
    for (const id of IDS)
      for (const lang of LANGS) {
        const { slides, html } = build(starter(id, lang), lang);
        const kinds = [...html.matchAll(/<section class="slide" data-kind="(\w+)" data-slide="(\d+)"/g)];
        expect(kinds.map((k) => k[1]), `${id} ${lang}`).toEqual(slides.map((s) => s.kind));
        expect(kinds.map((k) => Number(k[2]))).toEqual(slides.map((_, i) => i + 1));
        expect(json(html, 'fts-config').progress).toEqual(slides.map((_, i) => translate(lang, 'present.progress', { n: i + 1, total: slides.length })));
        // The credit sits in the deck's footer, outside the slides, so it shows on every page.
        expect(html).toContain(`<div class="foot" data-credit><a href="${STUDIO_URL}">${translate(lang, 'present.credit')}</a>`);
        expect(html).toMatch(new RegExp(`<html lang="${lang}">`));
      }
  });

  it('covers every kind of slide, with play data for loops and runs', () => {
    for (const lang of LANGS) {
      const model = complete(lang);
      const { data, slides, html } = build(model, lang);
      expect(new Set(slides.map((s) => s.kind))).toEqual(new Set(['forces', 'build', 'map', 'loop', 'run', 'futures', 'signposts', 'tunnel', 'conclusion']));
      const play = json(html, 'fts-play') as ({ links: string[] } | { lines: string[][]; readings: string[] } | null)[];
      expect(play).toHaveLength(slides.length);
      slides.forEach((s, i) => {
        const p = play[i];
        if (s.kind === 'loop') expect(p).toEqual({ links: data.loops.find((l) => l.key === s.loopKey)!.linkIds });
        else if (s.kind === 'run') {
          const r = p as { lines: string[][]; readings: string[] };
          const times = data.runs[s.run ?? 0].result.times;
          expect(r.readings.length).toBeGreaterThan(10);
          expect(r.readings.length).toBeLessThanOrEqual(301);
          expect(r.readings[0]).toBe(timeReading((k, q) => translate(lang, k, q), model.meta, 0));
          expect(r.readings.at(-1)).toBe(timeReading((k, q) => translate(lang, k, q), model.meta, times.at(-1)!));
          for (const line of r.lines) expect(line).toHaveLength(r.readings.length);
        } else expect(p).toBeNull();
      });
      // Loop slides carry the arrows the player lights.
      const loop = slides.findIndex((s) => s.kind === 'loop');
      const section = html.split('<section class="slide"')[loop + 1];
      for (const id of (play[loop] as { links: string[] }).links) expect(section).toContain(`data-link="${id}"`);
    }
  });

  it('escapes the model’s words and ships a player that parses', () => {
    const base = starter(AGENCY, 'en');
    const model = { ...base, meta: { ...base.meta, title: '</script><script>alert(1)</script> & "co"' } };
    const { html } = build(model, 'en');
    expect(html).not.toContain('<script>alert(1)');
    expect(html).toContain('&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;co&quot;');
    expect(json(html, 'fts-config').title).toBe(model.meta.title);
    expect(html.match(/<script\b/g)).toHaveLength(3);
    expect(() => new Script(player(html))).not.toThrow();
    expect(player(html)).toContain('prefers-reduced-motion: reduce');
  });
});
