import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { LOCALES, translate, useLocale } from '../i18n';
import { formatterFor } from '../i18n/format';
import { normalizeModel } from '../engine/model';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { starterById } from '../templates/byId';
import { localizeStarter } from '../templates/translations';
import { ACCENTS, accentWord, carouselPages, contrast, fit, HOUSE, MAX_BODY_WORDS, MAX_PAGES, MAX_TITLE_WORDS, words } from './carousel';
import { presentationData, presentationSlides } from './presentationSlides';
import { TINTS, tintHex } from './tints';

// The carousel is built in Node like the landscape PDF (exportPdf.test.ts): svg2pdf only records where each picture
// goes, every text, rectangle and link is recorded in drawing order with its page, font, size and colour, and the
// fonts are read from disk instead of fetched.
type Drawn = { seq: number; page: number; text: string; x: number; y: number; size: number; lines: number; lhf: number; align?: string; font: string; style: string; color: string; width: number };
type Rect = { seq: number; page: number; x: number; y: number; w: number; h: number; color: string; round: boolean };
type Box = { seq: number; page: number; x: number; y: number; width: number; height: number };
const rec = vi.hoisted(() => ({
  /** jsPDF reads a colour back from its 0..1 values, one step off at times (#383838 for #393939): snap to the house's. */
  snap: (hex: string) => {
    const known = ['#393939', '#474747', '#FFFFFF', '#C9C5BD', '#F37A21', '#FFCC01', '#AED002', '#00BFFF'];
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const c = rgb(hex);
    return known.find((k) => rgb(k).every((v, i) => Math.abs(v - c[i]) <= 1)) ?? hex.toUpperCase();
  },
  seq: 0,
  texts: [] as Drawn[],
  rects: [] as Rect[],
  svgs: [] as Box[],
  links: [] as { page: number; x: number; y: number; w: number; h: number; url: string }[],
  credits: [] as { page: number; size: number; top: number }[],
  docs: [] as import('jspdf').jsPDF[],
  saved: [] as string[],
}));
const PT = 25.4 / 72;

vi.mock('svg2pdf.js', () => ({
  svg2pdf: async (_el: unknown, doc: { getCurrentPageInfo: () => { pageNumber: number } }, o: { x: number; y: number; width: number; height: number }) => {
    rec.svgs.push({ seq: rec.seq++, page: doc.getCurrentPageInfo().pageNumber, ...o });
  },
}));
vi.mock('jspdf', async (importOriginal) => {
  const real = await importOriginal<typeof import('jspdf')>();
  function jsPDF(this: unknown, ...args: ConstructorParameters<typeof real.jsPDF>) {
    const doc = new real.jsPDF(...args);
    rec.docs.push(doc);
    const page = () => doc.getCurrentPageInfo().pageNumber;
    const text = doc.text.bind(doc);
    doc.text = ((t: string | string[], x: number, y: number, o?: import('jspdf').TextOptionsLight) => {
      const lines = Array.isArray(t) ? t : [t];
      const f = doc.getFont();
      rec.texts.push({
        seq: rec.seq++,
        page: page(),
        text: lines.join('\n'),
        x,
        y,
        size: doc.getFontSize(),
        lines: lines.length,
        lhf: o?.lineHeightFactor ?? 1.15,
        align: o?.align,
        font: f.fontName,
        style: f.fontStyle,
        color: rec.snap(doc.getTextColor()),
        width: doc.getTextWidth(lines[0] ?? ''),
      });
      return text(t, x, y, o);
    }) as typeof doc.text;
    const rect = doc.rect.bind(doc);
    doc.rect = ((x: number, y: number, w: number, h: number, s?: string) => {
      rec.rects.push({ seq: rec.seq++, page: page(), x, y, w, h, color: rec.snap(doc.getFillColor()), round: false });
      return rect(x, y, w, h, s);
    }) as typeof doc.rect;
    const rounded = doc.roundedRect.bind(doc);
    doc.roundedRect = ((x: number, y: number, w: number, h: number, rx: number, ry: number, s?: string) => {
      rec.rects.push({ seq: rec.seq++, page: page(), x, y, w, h, color: rec.snap(doc.getFillColor()), round: true });
      return rounded(x, y, w, h, rx, ry, s);
    }) as typeof doc.roundedRect;
    const link = doc.link.bind(doc);
    doc.link = ((x: number, y: number, w: number, h: number, o: { url: string }) => {
      rec.links.push({ page: page(), x, y, w, h, url: o.url });
      return link(x, y, w, h, o);
    }) as typeof doc.link;
    return doc;
  }
  return { ...real, jsPDF };
});
vi.mock('./pdfCredit', async (importOriginal) => {
  const real = await importOriginal<typeof import('./pdfCredit')>();
  return {
    ...real,
    drawCredit: (doc: import('jspdf').jsPDF, locale: never, fromBottom?: number, style?: { size?: number }) => {
      const box = real.drawCredit(doc, locale, fromBottom, style);
      rec.credits.push({ page: doc.getCurrentPageInfo().pageNumber, size: style?.size ?? 7, top: box.y });
      return box;
    },
  };
});
vi.mock('./carouselFonts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./carouselFonts')>();
  // @ts-expect-error node:fs has no types in this project
  const { readFileSync } = await import('node:fs');
  return {
    ...real,
    loadCarouselFonts: async () =>
      real.CAROUSEL_FONTS.map((font) => ({ font, data: readFileSync(new URL(`../assets/fonts/${font.file}`, import.meta.url)).toString('latin1') as string })),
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

/** The rules each page is held to: body text at least 24 pt on an 810 pt page (32 px at 1080 wide). */
const MIN_BODY_PT = 24;
const MAX_CHROME_PT = 14;
/** Grid tolerance: 1 pt. */
const TOL = PT;
const CAP: Record<string, number> = { Fraunces: 0.7, Inter: 0.7275 };
const onLine = (v: number, lines: number[]) => lines.some((l) => Math.abs(l - v) <= TOL);

describe('fit and accentWord', () => {
  it('keeps whole sentences while they fit, else the first words and an ellipsis', () => {
    expect(fit('One two. Three four five.', 3)).toBe('One two.');
    expect(fit('One two three four five', 3)).toBe('One two three…');
    expect(fit('A → B → C', 3)).toBe('A → B → C');
    expect(words('Burnout: 3 → 7 %')).toEqual(['Burnout:', '3', '7']);
  });
  it('accents the longest word, the first of equals, and none in a one-word headline', () => {
    expect(accentWord('R1 WORD OF MOUTH')).toBe(3);
    expect(accentWord('AGENCY GROWTH & BURNOUT')).toBe(3);
    expect(accentWord('FOUR FUTURES')).toBe(1);
    expect(accentWord('CONCLUSION')).toBe(-1);
  });
});

describe('carousel colours (house style, WCAG)', () => {
  it('reads on the dark page: body and diagram labels at least 4.5:1, headline accents at least 3:1 (large text)', async () => {
    const { DIAGRAM_PALETTE } = await import('./exportCarousel');
    expect(contrast(HOUSE.muted, HOUSE.page)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(HOUSE.white, HOUSE.page)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(HOUSE.blue, HOUSE.page)).toBeGreaterThanOrEqual(4.5);
    for (const a of ACCENTS) expect(contrast(a, HOUSE.page)).toBeGreaterThanOrEqual(3);
    // Diagram: card labels on every card colour, polarity signs and loop codes on their discs and on the page.
    const cards = [DIAGRAM_PALETTE.surface, ...TINTS.flatMap((t) => tintHex(t, 'dark')?.fill ?? [])];
    for (const c of cards) expect(contrast(DIAGRAM_PALETTE.ink, c), c).toBeGreaterThanOrEqual(4.5);
    for (const ink of [DIAGRAM_PALETTE.inkSoft, DIAGRAM_PALETTE.R, DIAGRAM_PALETTE.B]) {
      expect(contrast(ink, DIAGRAM_PALETTE.surface), ink).toBeGreaterThanOrEqual(4.5);
      expect(contrast(ink, HOUSE.page), ink).toBeGreaterThanOrEqual(4.5);
    }
  });
});

const cases = BUILTIN_TEMPLATES.flatMap((s) => LOCALES.map((locale) => [s.meta.id, locale] as const));

describe('LinkedIn carousel (B-133)', () => {
  it.each(cases)('%s (%s): house style on the grid, 4:5 pages, cover first, credit last, short large text', async (id, locale) => {
    rec.texts.length = rec.rects.length = rec.svgs.length = rec.links.length = rec.credits.length = rec.docs.length = rec.saved.length = 0;
    useLocale.setState({ locale });
    const model = normalizeModel(localizeStarter(starterById(id), locale))!;
    const t = (k: Parameters<typeof translate>[1], p?: Parameters<typeof translate>[2]) => translate(locale, k, p);
    const fmt = formatterFor(locale);
    const data = presentationData(model);
    const slides = presentationSlides(model, data, t, fmt);
    const pages = carouselPages(model, slides, data, t, fmt);
    const { downloadCarouselPdf, PAGE_W, PAGE_H, GRID, BAR, LOGO_RATIO, WEBSITE, barColor } = await import('./exportCarousel');
    await downloadCarouselPdf(model, slides, { data, t, fmt });
    const doc = rec.docs.at(-1)!;
    const n = doc.getNumberOfPages();
    const credit = translate(locale, 'present.credit');

    expect(rec.saved).toEqual([`${model.meta.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-carousel.pdf`]);
    expect(n).toBe(pages.length);
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(MAX_PAGES);
    expect(pages[0].kind).toBe('cover');
    expect(pages.at(-1)!.kind).toBe('closing');
    expect(rec.credits.map((c) => c.page)).toEqual(pages.map((_, i) => i + 1));
    expect(rec.credits.at(-1)!.size).toBeGreaterThanOrEqual(MIN_BODY_PT);
    expect(rec.texts.filter((x) => x.page === n && x.text === credit && x.size >= MIN_BODY_PT)).toHaveLength(1);
    expect(rec.texts.every((x) => x.font === 'Fraunces' || x.font === 'Inter'), 'only the carousel fonts').toBe(true);
    expect(barColor(0)).toBe(HOUSE.orange.toLowerCase());
    expect(barColor(0.5)).toBe(HOUSE.lime.toLowerCase());
    expect(barColor(1)).toBe(HOUSE.blue.toLowerCase());
    expect(BAR.split / PAGE_W).toBeCloseTo(0.87, 6);

    for (let p = 1; p <= n; p++) {
      const page = pages[p - 1];
      const tag = `${id} p${p} ${page.kind}`;
      // 4:5 portrait, 810 x 1012.5 pt.
      const mb = doc.getPageInfo(p).pageContext.mediaBox;
      expect(mb.topRightX - mb.bottomLeftX).toBeCloseTo(810, 1);
      expect(mb.topRightY - mb.bottomLeftY).toBeCloseTo(1012.5, 1);
      expect((mb.topRightX - mb.bottomLeftX) / (mb.topRightY - mb.bottomLeftY)).toBeCloseTo(1080 / 1350, 4);

      const texts = rec.texts.filter((x) => x.page === p);
      const rects = rec.rects.filter((r) => r.page === p);
      const svgs = rec.svgs.filter((s) => s.page === p);

      // 1. A flat #393939 page first.
      expect(rects[0]).toMatchObject({ x: 0, y: 0, color: HOUSE.page });
      expect(rects[0].w).toBeCloseTo(PAGE_W, 3);
      expect(rects[0].h).toBeCloseTo(PAGE_H, 3);

      // 2. The bar, drawn last: slices over the first 87 % (orange, lime, blue), then the solid blue block.
      const barRects = rects.slice(-(BAR.slices + 1));
      const firstBar = barRects[0].seq;
      expect([...texts, ...svgs].every((x) => x.seq < firstBar), `${tag}: nothing after the bar`).toBe(true);
      expect(barRects.every((r) => r.y === 0 && Math.abs(r.h - BAR.h) < 1e-6)).toBe(true);
      expect(barRects[0].x).toBe(0);
      expect(barRects.at(-1)).toMatchObject({ color: HOUSE.blue });
      expect(barRects.at(-1)!.x).toBeCloseTo(BAR.split, 6);
      expect(barRects.at(-1)!.x + barRects.at(-1)!.w).toBeCloseTo(PAGE_W, 6);

      // 3. Headlines: Fraunces, all caps, one key word in the second colour.
      const heads = texts.filter((x) => x.font === 'Fraunces');
      expect(heads.length, tag).toBeGreaterThan(0);
      for (const h of heads) expect(h.text).toBe(h.text.toLocaleUpperCase(locale));
      const titleWords = heads.map((x) => x.text.trim()).join(' ').split(/\s+/);
      expect(words(titleWords.join(' ')).length, tag).toBeLessThanOrEqual(MAX_TITLE_WORDS);
      const big = page.kind === 'cover' || page.kind === 'closing';
      const [base, accentSet] = big ? [HOUSE.blue, [HOUSE.white]] : [HOUSE.white, ACCENTS.map((a) => a.toUpperCase())];
      const accented = heads.filter((x) => x.color !== base);
      expect(accented.length, tag).toBe(titleWords.length > 1 ? 1 : 0);
      for (const a of accented) expect(accentSet).toContain(a.color);
      if (titleWords.length > 1) expect(accented[0].text.trim()).toBe(titleWords[accentWord(titleWords.join(' '))]);

      // 4. The kicker: blue bold caps, the first Inter text on the page. Running text muted.
      const kicker = texts.find((x) => x.font === 'Inter')!;
      expect(kicker).toMatchObject({ style: 'bold', color: HOUSE.blue });
      expect(kicker.text).toBe(kicker.text.toLocaleUpperCase(locale));

      // Sizes and words: all but the footer at least 24 pt; at most 30 words besides title, credit and website.
      const chrome = texts.filter((x) => x.size <= MAX_CHROME_PT);
      expect(chrome.length).toBeGreaterThanOrEqual(2);
      for (const c of chrome) expect(Math.abs(c.y - GRID.y[10]), `${tag} "${c.text}"`).toBeLessThanOrEqual(TOL);
      const body = texts.filter((x) => x.font === 'Inter' && x.size > MAX_CHROME_PT && x.text !== credit && x.text !== WEBSITE);
      for (const b of body) expect(b.size, `${tag} "${b.text}"`).toBeGreaterThanOrEqual(MIN_BODY_PT);
      expect(words(body.map((x) => x.text).join(' ')).length, `${tag} ${JSON.stringify(body.map((x) => x.text))}`).toBeLessThanOrEqual(MAX_BODY_WORDS);
      for (const b of body.filter((x) => x.style === 'normal')) expect(b.color, `${tag} "${b.text}"`).toBe(HOUSE.muted);

      // 6. The grid: every text box starts, ends or centres on a vertical grid line (a run continuing the previous
      // run on its line excepted), and every block of lines has its cap top, last baseline or middle on a
      // horizontal one; all but the footer inside the 1/10 margins.
      for (const x of texts) {
        const continues = texts.some((o) => o !== x && Math.abs(o.y - x.y) < 1e-6 && !o.align && !x.align && Math.abs(o.x + o.width - x.x) < 0.5);
        if (!continues) expect(onLine(x.x, GRID.x), `${tag} "${x.text}" x=${(x.x / PT).toFixed(1)}pt`).toBe(true);
      }
      const lastBase = (d: Drawn) => d.y + (d.lines - 1) * d.size * PT * d.lhf;
      const blocks: Drawn[][] = [];
      for (const x of [...texts].sort((a, b) => a.seq - b.seq)) {
        const into = blocks.find((b) => {
          const l = b.at(-1)!;
          if (l.font !== x.font || l.style !== x.style || l.size !== x.size) return false;
          const gap = x.y - lastBase(l);
          return Math.abs(x.y - l.y) < 1e-6 || (gap > 0 && gap <= 1.3 * x.size * PT);
        });
        if (into) into.push(x);
        else blocks.push([x]);
      }
      for (const b of blocks) {
        const capTop = Math.min(...b.map((d) => d.y)) - CAP[b[0].font] * b[0].size * PT;
        const end = Math.max(...b.map(lastBase));
        const ok = onLine(capTop, GRID.y) || onLine(end, GRID.y) || onLine((capTop + end) / 2, GRID.y);
        expect(ok, `${tag} block "${b.map((d) => d.text).join(' | ').slice(0, 60)}" cap top ${(capTop / PT).toFixed(1)}pt, baseline ${(end / PT).toFixed(1)}pt`).toBe(true);
        if (b[0].size > MAX_CHROME_PT) {
          expect(capTop, tag).toBeGreaterThanOrEqual(GRID.y[1] - TOL);
          expect(end, `${tag} "${b[0].text}"`).toBeLessThanOrEqual(GRID.y[9] + TOL);
          for (const d of b) expect(d.align === 'right' ? d.x : d.x + (d.align === 'center' ? d.width / 2 : d.width), `${tag} "${d.text}"`).toBeLessThanOrEqual(GRID.x[9] + 0.5);
        }
      }
      for (const s of svgs) {
        expect(s.x, tag).toBeGreaterThanOrEqual(GRID.x[1] - TOL);
        expect(s.x + s.width, tag).toBeLessThanOrEqual(GRID.x[9] + TOL);
        expect(s.y + s.height, tag).toBeLessThanOrEqual(GRID.y[9] + TOL);
      }

      // 7. The logo straight on the cover and closing page (no plate), from 1/10, its bottom on 9/10; the website
      // on both; the closing page's blue pill with the link on the shape.
      const logos = svgs.filter((s) => Math.abs(s.width / s.height - LOGO_RATIO) < 0.01);
      if (big) {
        expect(logos, tag).toHaveLength(1);
        const [l] = logos;
        expect(onLine(l.x, [GRID.x[1]]) && onLine(l.y + l.height, [GRID.y[9]]), tag).toBe(true);
        const behind = rects.filter((r) => r !== rects[0] && r.seq < l.seq && r.x < l.x + l.width && r.x + r.w > l.x && r.y < l.y + l.height && r.y + r.h > l.y);
        expect(behind, tag).toEqual([]);
        expect(texts.some((x) => x.text === WEBSITE && x.size >= MIN_BODY_PT)).toBe(true);
      } else expect(['build', 'map', 'loop'].includes(page.kind) ? [] : logos, tag).toEqual([]);
      if (page.kind === 'closing') {
        const pill = rects.find((r) => r.round)!;
        expect(pill).toMatchObject({ color: HOUSE.blue });
        expect(rec.links.filter((k) => k.page === p)).toEqual([{ page: p, x: pill.x, y: pill.y, w: pill.w, h: pill.h, url: 'https://coachsteff.live' }]);
        const label = texts.find((x) => x.text === WEBSITE && x.size >= MIN_BODY_PT)!;
        expect(label).toMatchObject({ style: 'bold', color: HOUSE.white, align: 'center' });
        expect(label.x).toBeCloseTo(pill.x + pill.w / 2, 6);
      } else expect(rec.links.filter((k) => k.page === p)).toEqual([]);
      // Flat: besides the page, the bar and the pill only the chart's small colour swatches.
      for (const r of rects.filter((q) => q !== rects[0] && !barRects.includes(q) && !q.round)) expect(r.w * r.h, `${tag} swatch`).toBeLessThan(40);
    }

    // The diagrams on the build, map and loop pages, as wide as the margins or at least a third of the page tall.
    const diagramPages = pages.flatMap((pg, i) => (['build', 'map', 'loop'].includes(pg.kind) ? [i + 1] : []));
    const diagrams = rec.svgs.filter((s) => diagramPages.includes(s.page));
    expect(diagrams.map((d) => d.page)).toEqual(diagramPages);
    // Each as large as its room allows: as wide as the margins, or reaching down to 9/10.
    for (const d of diagrams) expect(d.width >= GRID.x[9] - GRID.x[1] - TOL || Math.abs(d.y + d.height - GRID.y[9]) <= TOL, `p${d.page}`).toBe(true);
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
