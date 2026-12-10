import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { LOCALES, translate, useLocale } from '../i18n';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import type { PdfBox } from './pdfCredit';

// The PDF is built in Node: svg2pdf (which needs a live DOM) only records where the diagram goes, and every text
// call is recorded with its page and font size, so the test sees each page's layout without a browser.
type Drawn = { page: number; text: string; x: number; y: number; size: number; lines: number; lhf: number; align?: string };
const rec = vi.hoisted(() => ({ texts: [] as Drawn[], diagrams: [] as { page: number; x: number; y: number; width: number; height: number }[], credits: [] as { page: number; box: PdfBox }[] }));
const PT = 25.4 / 72;

vi.mock('svg2pdf.js', () => ({
  svg2pdf: async (_el: unknown, doc: { getCurrentPageInfo: () => { pageNumber: number } }, o: { x: number; y: number; width: number; height: number }) => {
    rec.diagrams.push({ page: doc.getCurrentPageInfo().pageNumber, ...o });
  },
}));
vi.mock('jspdf', async (importOriginal) => {
  const real = await importOriginal<typeof import('jspdf')>();
  function jsPDF(this: unknown, ...args: ConstructorParameters<typeof real.jsPDF>) {
    const doc = new real.jsPDF(...args);
    const text = doc.text.bind(doc);
    doc.text = ((t: string | string[], x: number, y: number, o?: import('jspdf').TextOptionsLight) => {
      const lines = Array.isArray(t) ? t : [t];
      rec.texts.push({ page: doc.getCurrentPageInfo().pageNumber, text: lines.join('\n'), x, y, size: doc.getFontSize(), lines: lines.length, lhf: o?.lineHeightFactor ?? 1.15, align: o?.align });
      return text(t, x, y, o);
    }) as typeof doc.text;
    return doc;
  }
  return { ...real, jsPDF };
});
vi.mock('./pdfCredit', async (importOriginal) => {
  const real = await importOriginal<typeof import('./pdfCredit')>();
  return {
    ...real,
    drawCredit: (doc: import('jspdf').jsPDF, ...rest: [never]) => {
      const box = real.drawCredit(doc, ...rest);
      rec.credits.push({ page: doc.getCurrentPageInfo().pageNumber, box });
      return box;
    },
  };
});
vi.mock('./exportImage', async (importOriginal) => ({ ...(await importOriginal<typeof import('./exportImage')>()), save: () => {} }));

const W = 297;
const H = 210;
const M = 14;
const g = globalThis as Record<string, unknown>;
const saved = { document: g.document, DOMParser: g.DOMParser };
beforeAll(() => {
  g.document = {
    createElement: () => ({ style: {}, replaceChildren() {}, remove() {} }),
    body: { appendChild() {} },
    importNode: (n: unknown) => n,
  };
  g.DOMParser = class {
    parseFromString() {
      return { documentElement: {} };
    }
  };
});
afterAll(() => Object.assign(g, saved));

describe('presentation PDF credit', () => {
  const model = BUILTIN_TEMPLATES.find((m) => m.meta.id === 'agency-growth-burnout') ?? BUILTIN_TEMPLATES[0];
  const slides = [
    ...model.walkthrough.map((w) => ({ title: w.title, note: w.note, factorIds: w.visibleFactorIds })),
    { title: 'The complete causal loop diagram', note: 'All variables and causal links together.', factorIds: model.factors.map((f) => f.id) },
  ];

  it.each(LOCALES)('puts the credit on every page, below the slide and inside the margin (%s)', async (locale) => {
    rec.texts.length = rec.diagrams.length = rec.credits.length = 0;
    useLocale.setState({ locale });
    const { downloadPresentationPdf } = await import('./exportPdf');
    await downloadPresentationPdf(model, slides, (n, of) => `${n}/${of}`);
    const credit = translate(locale, 'present.credit');
    expect(credit).toMatch(/Future Thinking Studio .* CoachSteff$/);

    expect(slides.length).toBeGreaterThan(1);
    expect(rec.credits.map((c) => c.page)).toEqual(slides.map((_, i) => i + 1));
    for (const [i] of slides.entries()) {
      const page = i + 1;
      const drawn = rec.texts.filter((t) => t.page === page);
      expect(drawn.filter((t) => t.text === credit)).toHaveLength(1);
      const box = rec.credits[i].box;
      // Inside the page margin: within the left and right margins, and clear of the bottom edge.
      expect(box.x).toBeGreaterThanOrEqual(M);
      expect(box.x + box.w).toBeLessThanOrEqual(W - M);
      expect(box.y + box.h).toBeLessThanOrEqual(H - 4);
      // Below every slide's content: the diagram and every line of text above the footer line.
      const footBaseline = box.y + 0.72 * 7 * PT;
      const content = drawn.filter((t) => Math.abs(t.y - footBaseline) > 0.01);
      const bottoms = [
        ...rec.diagrams.filter((d) => d.page === page).map((d) => d.y + d.height),
        ...content.map((t) => t.y + (t.lines - 1) * t.size * PT * t.lhf + 0.21 * t.size * PT),
      ];
      expect(bottoms.length).toBeGreaterThan(1);
      expect(box.y).toBeGreaterThan(Math.max(...bottoms));
      // On the footer line it touches neither the copyright on the left nor the page number on the right.
      const footer = drawn.filter((t) => Math.abs(t.y - footBaseline) <= 0.01 && t.text !== credit);
      expect(footer).toHaveLength(2);
      const left = footer.find((t) => t.align !== 'right');
      const right = footer.find((t) => t.align === 'right');
      const width = (t: Drawn) => t.text.length * t.size * PT * 0.6;
      expect(left!.x + width(left!)).toBeLessThan(box.x);
      expect(right!.x - width(right!)).toBeGreaterThan(box.x + box.w);
    }
  });
});

describe('presentation PDF slides (B-129)', () => {
  it.each(LOCALES)('has one page per slide, each with its title in order and the credit (%s)', async (locale) => {
    rec.texts.length = rec.diagrams.length = rec.credits.length = 0;
    useLocale.setState({ locale });
    const { normalizeModel } = await import('../engine/model');
    const { localizeStarter } = await import('../templates/translations');
    const { formatterFor } = await import('../i18n/format');
    const { presentationData, presentationSlides } = await import('./presentationSlides');
    const { winAnsi } = await import('./pdfText');
    const base = normalizeModel(localizeStarter(BUILTIN_TEMPLATES.find((m) => m.meta.id === 'agency-growth-burnout')!, locale))!;
    const m = base.scenarioMatrix!;
    const model = {
      ...base,
      forces: [{ id: 'f1', name: 'AI', category: 'technological' as const, kind: 'uncertainty' as const, impact: 5 }],
      scenarioMatrix: { ...m, scenarios: { ...m.scenarios, q1: { ...m.scenarios.q1, signposts: [{ text: 'Rates fall' }] } } },
    };
    const t = (k: Parameters<typeof translate>[1], p?: Parameters<typeof translate>[2]) => translate(locale, k, p);
    const fmt = formatterFor(locale);
    const data = presentationData(model);
    const slides = presentationSlides(model, data, t, fmt);
    expect(new Set(slides.map((s) => s.kind))).toEqual(new Set(['forces', 'build', 'map', 'loop', 'run', 'futures', 'signposts', 'tunnel', 'conclusion']));
    const { downloadPresentationPdf } = await import('./exportPdf');
    await downloadPresentationPdf(model, slides, (n, of) => `${n}/${of}`, { data, t, fmt });
    expect(rec.credits.map((c) => c.page)).toEqual(slides.map((_, i) => i + 1));
    // Diagrams only on the diagram slides.
    expect(rec.diagrams.map((d) => d.page)).toEqual(slides.flatMap((s, i) => (['build', 'map', 'loop'].includes(s.kind) ? [i + 1] : [])));
    for (const [i, s] of slides.entries()) {
      const page = rec.texts.filter((x) => x.page === i + 1).map((x) => x.text.replace(/\n/g, ' ')).join(' ');
      expect(page).toContain(winAnsi(s.title));
    }
    const last = rec.texts.filter((x) => x.page === slides.length).map((x) => x.text.replace(/\n/g, ' ')).join(' ');
    for (const p of slides.at(-1)!.points!) expect(last).toContain(winAnsi(p).split(' ').slice(0, 4).join(' '));
  });
});
