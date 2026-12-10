import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { LOCALES, translate, useLocale } from '../i18n';
import { formatterFor } from '../i18n/format';
import { normalizeModel } from '../engine/model';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { starterById } from '../templates/byId';
import { localizeStarter } from '../templates/translations';
import { carouselPages, fit, MAX_BODY_WORDS, MAX_PAGES, MAX_TITLE_WORDS, words } from './carousel';
import { presentationData, presentationSlides } from './presentationSlides';
import { winAnsi } from './pdfText';

// The carousel is built in Node like the landscape PDF (exportPdf.test.ts): svg2pdf only records where each
// diagram goes, every text call is recorded with its page and font size, and the document is kept to read its pages.
type Drawn = { page: number; text: string; y: number; size: number; lines: number };
const rec = vi.hoisted(() => ({
  texts: [] as Drawn[],
  diagrams: [] as { page: number; x: number; y: number; width: number; height: number }[],
  credits: [] as { page: number; size: number; top: number }[],
  docs: [] as import('jspdf').jsPDF[],
  saved: [] as string[],
}));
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
    rec.docs.push(doc);
    const text = doc.text.bind(doc);
    doc.text = ((t: string | string[], x: number, y: number, o?: import('jspdf').TextOptionsLight) => {
      const lines = Array.isArray(t) ? t : [t];
      rec.texts.push({ page: doc.getCurrentPageInfo().pageNumber, text: lines.join('\n'), y, size: doc.getFontSize(), lines: lines.length });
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
    drawCredit: (doc: import('jspdf').jsPDF, locale: never, fromBottom?: number, size?: number) => {
      const box = real.drawCredit(doc, locale, fromBottom, size);
      rec.credits.push({ page: doc.getCurrentPageInfo().pageNumber, size: size ?? 7, top: box.y });
      return box;
    },
  };
});
vi.mock('./exportImage', async (importOriginal) => ({ ...(await importOriginal<typeof import('./exportImage')>()), save: (_b: Blob, name: string) => rec.saved.push(name) }));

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

/** The rules each text page is held to: body text at least 24 pt on an 810 pt page (32 px at 1080 wide). */
const MIN_BODY_PT = 24;
const MAX_CHROME_PT = 14;
const MIN_TITLE_PT = 40;

describe('fit', () => {
  it('keeps whole sentences while they fit, else the first words and an ellipsis', () => {
    expect(fit('One two. Three four five.', 3)).toBe('One two.');
    expect(fit('One two three four five', 3)).toBe('One two three…');
    expect(fit('A → B → C', 3)).toBe('A → B → C');
    expect(words('Burnout: 3 → 7 %')).toEqual(['Burnout:', '3', '7']);
  });
});

const cases = BUILTIN_TEMPLATES.flatMap((s) => LOCALES.map((locale) => [s.meta.id, locale] as const));

describe('LinkedIn carousel (B-133)', () => {
  it.each(cases)('%s (%s): portrait 4:5 pages, cover first, credit last, at most 20 pages, large short text', async (id, locale) => {
    rec.texts.length = rec.diagrams.length = rec.credits.length = rec.docs.length = rec.saved.length = 0;
    useLocale.setState({ locale });
    const model = normalizeModel(localizeStarter(starterById(id), locale))!;
    const t = (k: Parameters<typeof translate>[1], p?: Parameters<typeof translate>[2]) => translate(locale, k, p);
    const fmt = formatterFor(locale);
    const data = presentationData(model);
    const slides = presentationSlides(model, data, t, fmt);
    const pages = carouselPages(model, slides, data, t, fmt);
    const { downloadCarouselPdf, PAGE_H } = await import('./exportCarousel');
    await downloadCarouselPdf(model, slides, { data, t, fmt });
    const doc = rec.docs.at(-1)!;
    const n = doc.getNumberOfPages();

    expect(rec.saved).toEqual([`${model.meta.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-carousel.pdf`]);
    expect(n).toBe(pages.length);
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(MAX_PAGES);

    // Every page 1080 x 1350 in shape: 810 x 1012.5 pt.
    for (let p = 1; p <= n; p++) {
      const box = doc.getPageInfo(p).pageContext.mediaBox;
      const w = box.topRightX - box.bottomLeftX;
      const h = box.topRightY - box.bottomLeftY;
      expect(w).toBeCloseTo(810, 1);
      expect(h).toBeCloseTo(1012.5, 1);
      expect(w / h).toBeCloseTo(1080 / 1350, 4);
    }

    // A cover first, with the model's title; the closing page last, with the credit in body size.
    const credit = winAnsi(translate(locale, 'present.credit'));
    expect(pages[0].kind).toBe('cover');
    expect(rec.texts.filter((x) => x.page === 1 && x.size >= MIN_TITLE_PT).map((x) => x.text.replace(/\n/g, ' ')).join(' ')).toBe(winAnsi(pages[0].title));
    expect(pages.at(-1)!.kind).toBe('closing');
    expect(rec.credits.map((c) => c.page)).toEqual(pages.map((_, i) => i + 1));
    expect(rec.credits.at(-1)!.size).toBeGreaterThanOrEqual(MIN_BODY_PT);
    expect(rec.texts.filter((x) => x.page === n && x.text === credit && x.size >= MIN_BODY_PT)).toHaveLength(1);

    // Each page: title in title size and within its word cap; all else in body size or larger and within the body's
    // word cap; header and footer are the only small text; nothing runs into the footer.
    for (let p = 1; p <= n; p++) {
      const drawn = rec.texts.filter((x) => x.page === p);
      const chrome = drawn.filter((x) => x.size <= MAX_CHROME_PT);
      for (const c of chrome) expect(c.y < 22 || c.y > PAGE_H - 26, `${id} p${p} "${c.text}" at ${c.y}`).toBe(true);
      const titles = drawn.filter((x) => x.size >= MIN_TITLE_PT);
      const body = drawn.filter((x) => x.size > MAX_CHROME_PT && x.size < MIN_TITLE_PT && !(p === n && x.text === credit));
      expect(titles.length).toBeGreaterThan(0);
      expect(words(titles.map((x) => x.text).join(' ')).length).toBeLessThanOrEqual(MAX_TITLE_WORDS);
      for (const b of body) expect(b.size, `${id} p${p} "${b.text}"`).toBeGreaterThanOrEqual(MIN_BODY_PT);
      expect(words(body.map((x) => x.text).join(' ')).length, `${id} p${p} ${pages[p - 1].kind} ${JSON.stringify(body.map((x) => x.text))}`).toBeLessThanOrEqual(MAX_BODY_WORDS);
      const foot = rec.credits.find((c) => c.page === p)!;
      for (const x of [...titles, ...body]) {
        if (p === n && x.text === credit) continue;
        const bottom = x.y + (x.lines - 1) * x.size * PT * 1.2;
        expect(bottom, `${id} p${p} "${x.text}"`).toBeLessThan(Math.min(PAGE_H - 26, foot.top - 2));
      }
      for (const d of rec.diagrams.filter((x) => x.page === p)) expect(d.y + d.height).toBeLessThan(PAGE_H - 26);
    }
    // The diagrams on the build, map and loop pages, at least as tall as a third of the page.
    const diagramPages = pages.flatMap((pg, i) => (['build', 'map', 'loop'].includes(pg.kind) ? [i + 1] : []));
    expect(rec.diagrams.map((d) => d.page)).toEqual(diagramPages);
    for (const d of rec.diagrams) expect(Math.max(d.height, d.width * 1.25)).toBeGreaterThan(PAGE_H / 3);
  });

  it('keeps a loop page for every loop of a starter with few, and tells the condensing rule when it drops some', () => {
    const t = (k: Parameters<typeof translate>[1], p?: Parameters<typeof translate>[2]) => translate('en', k, p);
    const fmt = formatterFor('en');
    for (const s of BUILTIN_TEMPLATES) {
      const model = normalizeModel(localizeStarter(s, 'en'))!;
      const data = presentationData(model);
      const pages = carouselPages(model, presentationSlides(model, data, t, fmt), data, t, fmt);
      const loops = pages.filter((p) => p.kind === 'loop').length;
      const map = pages.find((p) => p.kind === 'map')!;
      if (loops < data.loops.length) expect(map.body.join(' ')).toContain(`of ${data.loops.length} feedback loops`);
      else expect(loops).toBe(data.loops.length);
    }
  });
});
