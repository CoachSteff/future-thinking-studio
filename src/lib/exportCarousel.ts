import { jsPDF } from 'jspdf';
import { svg2pdf } from 'svg2pdf.js';
import { QUADRANTS, type ScenarioModel } from '../engine/types';
import { useLocale } from '../i18n';
import logoSvg from '../assets/coachsteff.svg?raw';
import { ACCENTS, accentWord, carouselPages, chartLegendColor, HOUSE, type CarouselPage } from './carousel';
import { CAROUSEL_FONTS, DISPLAY, loadCarouselFonts, TEXT } from './carouselFonts';
import { COPYRIGHT, DARK_PALETTE, fileName, modelToSvg, type Palette, save, SOFTWARE } from './exportImage';
import { drawCredit } from './pdfCredit';
import type { SlideContext } from './pdfSlides';
import { svgForPdf } from './pdfText';
import { usePreferences } from './preferences';
import { chartFactors, chartShares, type Slide } from './presentationSlides';
import { timeAxisLabel } from './timeReading';

/**
 * The Presentation as a LinkedIn carousel (B-133), in Steff's house style (slide-designer skill, "House style" and
 * "Layout grid"): portrait pages of 1080 x 1350 (810 x 1012.5 pt, LinkedIn's 4:5), a flat #393939 page, the
 * orange > lime > blue bar on top, italic caps headlines with one key word in a second colour, blue caps kickers
 * and muted running text. Everything is placed on her grid of thirds and fifths, scaled to 1080 x 1350: content
 * inside the 1/10 margins, the footer on the 1/20 lines, type placed by its cap top or baseline.
 *
 * Positions below are in px of the 1080 x 1350 page; `K` turns them into the document's mm. Font sizes are in pt
 * (1 pt = 4/3 px at 1080 wide): headlines `TITLE` (59 px), the body of a page without a picture `LEAD` (48 px), of
 * one with a picture `BODY` (37 px), kickers, legends and the closing credit `SMALL` (32 px), the footer `CHROME`.
 * The PDF library and the fonts load only when someone asks for a carousel.
 */

const PT = 25.4 / 72;
/** The page in mm: 810 x 1012.5 pt. */
export const PAGE_W = 810 * PT;
export const PAGE_H = 1012.5 * PT;
const K = PAGE_W / 1080;
export const SIZES = { TITLE: 44, LEAD: 36, BODY: 28, SMALL: 24, CHROME: 14 } as const;
const px = (pt: number) => (pt * 4) / 3;

/** Steff's grid at 1080 x 1350, in px: 1/20, 1/10, 1/5, 1/3, 2/5, 1/2, 3/5, 2/3, 4/5, 9/10, 19/20. */
const FRACTIONS = [1 / 20, 1 / 10, 1 / 5, 1 / 3, 2 / 5, 1 / 2, 3 / 5, 2 / 3, 4 / 5, 9 / 10, 19 / 20];
const GX = FRACTIONS.map((f) => f * 1080);
const GY = FRACTIONS.map((f) => f * 1350);
const [X20, X10, , X3, , XMID, , , , X90, X95] = GX;
const [, Y10, Y5, Y3, Y25, , Y35, Y23, Y45, Y90, Y95] = GY;
/** The grid lines in mm, for tests and the grid overlay. */
export const GRID = { x: GX.map((v) => v * K), y: GY.map((v) => v * K) };
/** The top bar: 1.2 % of the page high (as in Steff's decks), a gradient over 87 % of the width, then solid blue. */
export const BAR = { h: 0.012 * 1350 * K, split: 0.87 * PAGE_W, slices: 120 };
const BAR_STOPS: [number, string][] = [
  [0, HOUSE.orange],
  [0.5, HOUSE.lime],
  [1, HOUSE.blue],
];
/** The diagram in the theme's dark colours, its loop colours lightened to read on the dark cards. */
export const DIAGRAM_PALETTE: Palette = { ...DARK_PALETTE, R: '#FFB27A', B: '#CFB3FF' };
/** Card labels on the diagrams, in svg px (the studio's own cards use 14). */
export const LABEL_SIZE = 19;
/** The logo's own box (its viewBox), for its proportions. */
export const LOGO_RATIO = 1600 / 761;
export const WEBSITE = 'CoachSteff.live';
const URL = 'https://coachsteff.live';
const DIAGRAM: CarouselPage['kind'][] = ['build', 'map', 'loop'];
/** Pages with a picture under their words; the others set their words larger. */
const PICTURE: CarouselPage['kind'][] = [...DIAGRAM, 'run', 'futures'];

const capOf = (family: string) => CAROUSEL_FONTS.find((f) => f.family === family)!.cap;

function font(doc: jsPDF, family: string, style: string, size: number, color: string) {
  doc.setFont(family, style).setFontSize(size).setTextColor(color);
}

/** Wraps text to `w` px in the current font. */
const wrap = (doc: jsPDF, text: string, w: number) => doc.splitTextToSize(text, w * K) as string[];

/** Draws lines as one text box, its first cap top at `top` px; returns the last baseline in px. */
function block(doc: jsPDF, lines: string[], x: number, top: number, family: string, size: number, lh: number, align?: 'center' | 'right'): number {
  if (lines.length === 0) return top;
  const base = top + capOf(family) * px(size);
  doc.text(lines, x * K, base * K, { lineHeightFactor: lh, align });
  return base + (lines.length - 1) * px(size) * lh;
}

/** Paragraphs as one text box with a blank line between them. */
const paragraphs = (doc: jsPDF, ps: string[], w: number) => ps.flatMap((p, i) => [...(i > 0 ? [''] : []), ...wrap(doc, p, w)]);

/**
 * A headline: italic caps, leading 0.95, its key word (`accentWord`) in `accent`, the rest in `base`. Each line is
 * drawn in runs of one colour, its first cap top at `top` px. Returns the last baseline in px.
 */
function headline(doc: jsPDF, text: string, x: number, top: number, w: number, size: number, base: string, accent: string, locale: string): number {
  const caps = text.toLocaleUpperCase(locale);
  const key = accentWord(caps);
  font(doc, DISPLAY, 'normal', size, base);
  // A word wider than the column (a long Dutch compound) would be split: the headline gets smaller instead.
  const widest = Math.max(...caps.split(/\s+/).map((wd) => doc.getTextWidth(wd) / K));
  if (widest > w) font(doc, DISPLAY, 'normal', Math.max(SIZES.SMALL, Math.floor((size * w) / widest)), base);
  size = doc.getFontSize();
  const lines = wrap(doc, caps, w);
  const lh = px(size) * 0.95;
  let y = top + capOf(DISPLAY) * px(size);
  let index = 0;
  for (const line of lines) {
    const ws = line.split(' ');
    const at = key - index;
    index += ws.length;
    const runs = at >= 0 && at < ws.length ? [ws.slice(0, at).join(' '), ws[at], ws.slice(at + 1).join(' ')] : [line, '', ''];
    let cx = x;
    runs.forEach((run, i) => {
      if (!run) return;
      const text = i > 0 && cx > x ? ` ${run}` : run;
      doc.setTextColor(i === 1 ? accent : base);
      doc.text(text, cx * K, y * K);
      cx += doc.getTextWidth(text) / K;
    });
    y += lh;
  }
  return y - lh;
}

/** The wind tunnel's verdicts, one per line: the strategy's name bold and white, its verdict muted. */
function verdicts(doc: jsPDF, lines: string[], top: number, size: number): number {
  const lh = 1.25;
  const base = top + capOf(TEXT) * px(size);
  lines.forEach((line, i) => {
    const cut = line.lastIndexOf(': ');
    const [name, rest] = cut > 0 ? [line.slice(0, cut + 1), line.slice(cut + 1)] : [line, ''];
    const y = (base + i * px(size) * lh) * K;
    font(doc, TEXT, 'bold', size, HOUSE.white);
    doc.text(name, X10 * K, y);
    const w = doc.getTextWidth(name);
    font(doc, TEXT, 'normal', size, HOUSE.muted);
    if (rest) doc.text(rest, X10 * K + w, y);
  });
  return base + (lines.length - 1) * px(size) * lh;
}

/** The first grid line at or below `y` px. */
const snap = (y: number) => GY.find((g) => g >= y - 0.01) ?? Y90;

function chart(doc: jsPDF, model: ScenarioModel, page: CarouselPage, top: number, ctx: SlideContext) {
  const run = ctx.data.runs[page.run ?? 0];
  if (!run) return;
  const legend = page.legend ?? [];
  const lh = 1.25;
  // The legend's last baseline on 9/10, the axis numbers' baseline on 4/5, the plot above them.
  const axisBase = legend.length > 0 ? Y45 : Y90;
  const plotBottom = axisBase - px(SIZES.SMALL) - 12;
  const [x0, x1] = [X10, X90];
  const { times } = run.result;
  const horizon = model.meta.horizon || times.at(-1) || 1;
  doc.setDrawColor(HOUSE.muted).setLineWidth(0.5);
  doc.line(x0 * K, plotBottom * K, x1 * K, plotBottom * K);
  doc.line(x0 * K, top * K, x0 * K, plotBottom * K);
  font(doc, TEXT, 'normal', SIZES.SMALL, HOUSE.muted);
  doc.text('0', x0 * K, axisBase * K);
  doc.text(ctx.fmt.number(horizon), x1 * K, axisBase * K, { align: 'right' });
  doc.text(timeAxisLabel(ctx.t, model.meta), XMID * K, axisBase * K, { align: 'center' });
  chartFactors(model)
    .slice(0, legend.length)
    .forEach((f, i) => {
      const values = run.result.values[f.id];
      if (!values?.length) return;
      const every = Math.max(1, Math.ceil(values.length / 300));
      const pts = chartShares(values, f)
        .map((s, j) => [(x0 + (times[j] / horizon) * (x1 - x0)) * K, (top + (1 - s) * (plotBottom - top)) * K] as const)
        .filter((_, j) => j % every === 0 || j === values.length - 1);
      doc.setDrawColor(chartLegendColor(i)).setLineWidth(1.4);
      doc.lines(pts.slice(1).map((p, j) => [p[0] - pts[j][0], p[1] - pts[j][1]]), pts[0][0], pts[0][1], [1, 1], 'S');
    });
  if (legend.length === 0) return;
  // The legend: a swatch in each line's colour, the words muted and bold from 1/5, one text box whose last baseline
  // sits on 9/10.
  const step = px(SIZES.SMALL) * lh;
  const sw = px(SIZES.SMALL) * capOf(TEXT);
  const firstBase = Y90 - (legend.length - 1) * step;
  legend.forEach((_, i) => doc.setFillColor(chartLegendColor(i)).rect((GX[2] - 16 - sw) * K, (firstBase + i * step - sw) * K, sw * K, sw * K, 'F'));
  font(doc, TEXT, 'bold', SIZES.SMALL, HOUSE.muted);
  const lines = legend.map((l) => wrap(doc, l, X90 - GX[2])[0]);
  block(doc, lines, GX[2], firstBase - capOf(TEXT) * px(SIZES.SMALL), TEXT, SIZES.SMALL, lh);
}

function futures(doc: jsPDF, page: CarouselPage, top: number) {
  const names = page.names ?? [];
  // Two rows with their cap tops on grid lines (2/5 and 3/5, 1/2 and 2/3, or 3/5 and 4/5), two columns from 1/10
  // and 1/2.
  const rows = [
    [GY[4], GY[6]],
    [GY[5], GY[7]],
    [GY[6], GY[8]],
  ].find(([r]) => r >= top - 0.01) ?? [GY[6], GY[8]];
  const w = XMID - X10 - 36;
  // The largest size at which no name has a word wider than its column, so no word is ever split.
  font(doc, TEXT, 'bold', SIZES.LEAD, HOUSE.white);
  const widest = Math.max(...names.flatMap((nm, i) => `Q${i + 1} ${nm}`.split(/\s+/)).map((wd) => doc.getTextWidth(wd) / K));
  const size = [SIZES.LEAD, SIZES.BODY, SIZES.SMALL].find((sz) => (widest * sz) / SIZES.LEAD <= w) ?? SIZES.SMALL;
  QUADRANTS.forEach((_, i) => {
    const x = i % 2 === 0 ? X10 : XMID;
    const base = rows[Math.floor(i / 2)] + capOf(TEXT) * px(size);
    const q = `Q${i + 1}`;
    font(doc, TEXT, 'bold', size, HOUSE.white);
    const [line1, ...rest] = wrap(doc, `${q} ${names[i] ?? ''}`, w);
    font(doc, TEXT, 'bold', size, HOUSE.blue);
    doc.text(q, x * K, base * K);
    const qw = doc.getTextWidth(q) / K;
    font(doc, TEXT, 'bold', size, HOUSE.white);
    doc.text(line1.slice(q.length), (x + qw) * K, base * K);
    if (rest.length > 0) doc.text(rest, x * K, (base + px(size) * 1.2) * K, { lineHeightFactor: 1.2 });
  });
}

/** The CoachSteff logo, white, straight on the page: its left edge on `x` px, its bottom on `bottom` px. */
async function logo(doc: jsPDF, host: HTMLElement, x: number, bottom: number, w: number) {
  const el = document.importNode(new DOMParser().parseFromString(logoSvg, 'image/svg+xml').documentElement, true);
  host.replaceChildren(el);
  const h = w / LOGO_RATIO;
  await svg2pdf(el, doc, { x: x * K, y: (bottom - h) * K, width: w * K, height: h * K });
}

const mix = (a: string, b: string, u: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - u) + parseInt(b.slice(i, i + 2), 16) * u).toString(16).padStart(2, '0')).join('')}`;

/** The colour of the bar's gradient at `u` (0..1) of its length. */
export function barColor(u: number): string {
  const i = u <= BAR_STOPS[1][0] ? 0 : 1;
  const [p0, c0] = BAR_STOPS[i];
  const [p1, c1] = BAR_STOPS[i + 1];
  return mix(c0, c1, Math.max(0, Math.min(1, (u - p0) / (p1 - p0))));
}

/** The top bar, drawn last on each page: the gradient in thin slices, then the solid blue block. */
function bar(doc: jsPDF) {
  const w = BAR.split / BAR.slices;
  for (let i = 0; i < BAR.slices; i++) doc.setFillColor(barColor((i + 0.5) / BAR.slices)).rect(i * w, 0, w + 0.05, BAR.h, 'F');
  doc.setFillColor(HOUSE.blue).rect(BAR.split, 0, PAGE_W - BAR.split, BAR.h, 'F');
}

function gridOverlay(doc: jsPDF) {
  doc.setDrawColor('#FF2D55').setLineWidth(0.25);
  for (const x of GRID.x) doc.line(x, 0, x, PAGE_H);
  for (const y of GRID.y) doc.line(0, y, PAGE_W, y);
}

/** The cover's headline size in pt: as large as fills 2/5 to 3/5 from cap top to last baseline, at most 150 px. */
function coverSize(doc: jsPDF, text: string, locale: string): number {
  const caps = text.toLocaleUpperCase(locale);
  for (let n = 1; n <= 6; n++) {
    const sizePt = (Math.min(150, (Y35 - Y25) / (capOf(DISPLAY) + 0.95 * (n - 1))) * 3) / 4;
    font(doc, DISPLAY, 'normal', sizePt, HOUSE.blue);
    const fits = caps.split(/\s+/).every((wd) => doc.getTextWidth(wd) / K <= X90 - X10);
    if (fits && wrap(doc, caps, X90 - X10).length <= n) return sizePt;
  }
  return SIZES.TITLE;
}

export async function downloadCarouselPdf(model: ScenarioModel, slides: Slide[], ctx: SlideContext, opts: { grid?: boolean } = {}) {
  const pages = carouselPages(model, slides, ctx.data, ctx.t, ctx.fmt);
  const locale = useLocale.getState().locale;
  const { polarityNotation } = usePreferences.getState();
  const style = { theme: 'dark' as const, shadows: false, copyright: false };
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [PAGE_W, PAGE_H], compress: true });
  for (const { font: f, data } of await loadCarouselFonts()) {
    doc.addFileToVFS(f.file, data);
    doc.addFont(f.file, f.family, f.style);
  }
  const title = model.meta.title;
  doc.setProperties({ title, subject: title, creator: SOFTWARE, author: SOFTWARE, keywords: COPYRIGHT });
  // svg2pdf reads styles from the live document, so the SVG waits off screen while it is drawn.
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:0;height:0;overflow:hidden';
  document.body.appendChild(host);
  const W = X90 - X10;
  const nn = (v: number) => String(v).padStart(2, '0');
  try {
    for (const [i, page] of pages.entries()) {
      if (i > 0) doc.addPage([PAGE_W, PAGE_H], 'portrait');
      doc.setFillColor(HOUSE.page).rect(0, 0, PAGE_W, PAGE_H, 'F');

      if (page.kind === 'cover') {
        // Steff's title pattern: kicker baseline on 1/3, headline from cap top 2/5 to last baseline 3/5, the lines
        // below from 2/3, the logo's bottom on 9/10 from 1/10 to 1/3, the website ending on 9/10.
        font(doc, TEXT, 'bold', SIZES.SMALL, HOUSE.blue);
        doc.text(page.kicker.toLocaleUpperCase(locale), X10 * K, Y3 * K);
        headline(doc, page.title, X10, Y25, W, coverSize(doc, page.title, locale), HOUSE.blue, HOUSE.white, locale);
        font(doc, TEXT, 'normal', SIZES.BODY, HOUSE.muted);
        block(doc, paragraphs(doc, page.body, W), X10, Y23, TEXT, SIZES.BODY, 1.25);
        await logo(doc, host, X10, Y90, X3 - X10);
        font(doc, TEXT, 'bold', SIZES.SMALL, HOUSE.white);
        doc.text(WEBSITE, X90 * K, Y90 * K, { align: 'right' });
      } else {
        const closing = page.kind === 'closing';
        font(doc, TEXT, 'bold', SIZES.SMALL, HOUSE.blue);
        block(doc, [page.kicker.toLocaleUpperCase(locale)], X10, Y10, TEXT, SIZES.SMALL, 1);
        const lastBase = closing
          ? headline(doc, page.title, X10, Y5, W, SIZES.TITLE, HOUSE.blue, HOUSE.white, locale)
          : headline(doc, page.title, X10, Y5, W, SIZES.TITLE, HOUSE.white, ACCENTS[i % ACCENTS.length], locale);
        const size = PICTURE.includes(page.kind) || closing ? SIZES.BODY : SIZES.LEAD;
        const bodyTop = snap(lastBase + 0.25 * px(SIZES.TITLE) + 48);
        font(doc, TEXT, 'normal', size, HOUSE.muted);
        const lines = page.kind === 'tunnel' ? page.body : paragraphs(doc, page.body, W);
        const bodyBase = page.kind === 'tunnel' ? verdicts(doc, lines, bodyTop, size) : block(doc, lines, X10, bodyTop, TEXT, size, 1.25);
        const top = lines.length > 0 ? snap(bodyBase + 0.25 * px(size) + 32) : bodyTop;
        if (DIAGRAM.includes(page.kind)) {
          const visible = new Set(page.factorIds ?? model.factors.map((f) => f.id));
          const hidden = new Set(model.factors.filter((f) => !visible.has(f.id)).map((f) => f.id));
          const { svg, width, height } = modelToSvg(model, polarityNotation, style, undefined, {
            hidden,
            title: false,
            loop: page.loopKey,
            crop: page.crop,
            labelSize: LABEL_SIZE,
            palette: DIAGRAM_PALETTE,
          });
          // As large as the margins and 9/10 allow, centred on 1/2; centred on the grid line nearest the middle of
          // the room it leaves, or else with its top on the grid line under the words.
          const scale = Math.min(W / width, (Y90 - top) / height);
          const dw = width * scale;
          const dh = height * scale;
          const mid = GY.filter((g) => g - dh / 2 >= top - 0.01 && g + dh / 2 <= Y90 + 0.01).sort((a, c) => Math.abs(a - (top + Y90) / 2) - Math.abs(c - (top + Y90) / 2))[0];
          const dy = mid !== undefined ? mid - dh / 2 : top;
          const el = document.importNode(new DOMParser().parseFromString(svgForPdf(svg), 'image/svg+xml').documentElement, true);
          host.replaceChildren(el);
          await svg2pdf(el, doc, { x: (XMID - dw / 2) * K, y: dy * K, width: dw * K, height: dh * K });
        } else if (page.kind === 'run') chart(doc, model, page, top, ctx);
        else if (page.kind === 'futures') futures(doc, page, top);
        if (closing) {
          // The credit centred on 1/2 with its baseline on 2/3; the button from 2/5 to 4/5, centred on 3/5 and 4/5,
          // clear of the logo, whose bottom sits on 9/10 from 1/10 to 1/3.
          drawCredit(doc, locale, PAGE_H - Y23 * K, { size: SIZES.SMALL, font: TEXT, color: HOUSE.muted });
          const ph = 96;
          const pill = { x: GX[4] * K, y: (Y45 - ph / 2) * K, w: (GX[8] - GX[4]) * K, h: ph * K };
          doc.setFillColor(HOUSE.blue).roundedRect(pill.x, pill.y, pill.w, pill.h, pill.h / 2, pill.h / 2, 'F');
          doc.link(pill.x, pill.y, pill.w, pill.h, { url: URL });
          font(doc, TEXT, 'bold', SIZES.BODY, HOUSE.white);
          doc.text(WEBSITE, GX[6] * K, (Y45 + (capOf(TEXT) * px(SIZES.BODY)) / 2) * K, { align: 'center' });
          await logo(doc, host, X10, Y90, X3 - X10);
        }
      }

      // Footer on the 1/20 lines: the website, the credit (on the closing page it sits above), the page number.
      font(doc, TEXT, 'bold', SIZES.CHROME, HOUSE.muted);
      doc.text(WEBSITE, X20 * K, Y95 * K);
      if (page.kind !== 'closing') drawCredit(doc, locale, PAGE_H - Y95 * K, { size: SIZES.CHROME, font: TEXT, color: HOUSE.muted });
      font(doc, TEXT, 'normal', SIZES.CHROME, HOUSE.muted);
      doc.text(`${nn(i + 1)} / ${nn(pages.length)}`, X95 * K, Y95 * K, { align: 'right' });
      bar(doc);
      if (opts.grid) gridOverlay(doc);
    }
  } finally {
    host.remove();
  }
  save(doc.output('blob'), carouselFileName(model, opts.grid));
}

export const carouselFileName = (model: ScenarioModel, grid = false) => fileName(model, 'pdf').replace(/\.pdf$/, grid ? '-carousel-grid.pdf' : '-carousel.pdf');
