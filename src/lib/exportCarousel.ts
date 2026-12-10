import { jsPDF } from 'jspdf';
import { svg2pdf } from 'svg2pdf.js';
import { QUADRANTS, type ScenarioModel } from '../engine/types';
import { useLocale } from '../i18n';
import { carouselPages, chartLegendColor, type CarouselPage } from './carousel';
import { COPYRIGHT, fileName, modelToSvg, save, SOFTWARE } from './exportImage';
import { drawCredit, type PdfBox } from './pdfCredit';
import type { SlideContext } from './pdfSlides';
import { FONT, svgForPdf, winAnsi } from './pdfText';
import { DEFAULT_EXPORT_STYLE, usePreferences } from './preferences';
import { chartFactors, chartShares, type Slide } from './presentationSlides';
import { timeAxisLabel } from './timeReading';

/**
 * The Presentation as a LinkedIn carousel (B-133): a portrait PDF of 1080 x 1350 (810 x 1012.5 pt, LinkedIn's 4:5
 * portrait), one idea per page from `carouselPages`, set large enough to read on a phone. Text sizes, in points on
 * an 810 pt wide page (1 pt = 4/3 px at 1080 wide): titles `TITLE` (59 px), the body of a page without a picture
 * `LEAD` (48 px), of one with a picture `BODY` (37 px), legends and scenario names `SMALL` (32 px), and only the
 * header and footer at `CHROME`. Like the landscape PDF this module
 * loads only when someone asks for it.
 */

const PT = 25.4 / 72;
/** The page in mm: 810 x 1012.5 pt. */
export const PAGE_W = 810 * PT;
export const PAGE_H = 1012.5 * PT;
export const SIZES = { COVER: 60, TITLE: 44, LEAD: 36, BODY: 28, SMALL: 24, CHROME: 14 } as const;
const M = 22;
const INK = '#1B1A17';
const INK_SOFT = '#524C42';
const INK_FAINT = '#8A8378';
const LINE = '#CFC6B8';
const CARD = '#F6F2EC';
const BRAND = '#F37A21';
const DIAGRAM: CarouselPage['kind'][] = ['build', 'map', 'loop'];
/** Pages with a picture under their words; the others set their words larger. */
const PICTURE: CarouselPage['kind'][] = [...DIAGRAM, 'run', 'futures'];
/** Room kept at the foot of each page for the page number and the credit. */
const FOOT = 26;

/** Draws `text` wrapped to `w`, its first line's cap height at `top`; returns the bottom of its last line. */
function para(doc: jsPDF, text: string, x: number, top: number, w: number, size: number, color: string, bold = false): number {
  doc.setFont(FONT, bold ? 'bold' : 'normal').setFontSize(size).setTextColor(color);
  const lines = doc.splitTextToSize(winAnsi(text), w) as string[];
  if (lines.length === 0) return top;
  const y = top + 0.72 * size * PT;
  doc.text(lines, x, y, { lineHeightFactor: 1.2 });
  return y + (lines.length - 1) * size * PT * 1.2 + size * PT * 0.22;
}

function chart(doc: jsPDF, model: ScenarioModel, page: CarouselPage, box: PdfBox, ctx: SlideContext) {
  const run = ctx.data.runs[page.run ?? 0];
  if (!run) return;
  const legend = page.legend ?? [];
  const lh = SIZES.SMALL * PT * 1.3;
  const ph = box.h - legend.length * lh - 22;
  const { x: px, w: pw } = box;
  const py = box.y;
  const { times } = run.result;
  const horizon = model.meta.horizon || times.at(-1) || 1;
  doc.setDrawColor(LINE).setLineWidth(0.6);
  doc.line(px, py + ph, px + pw, py + ph);
  doc.line(px, py, px, py + ph);
  doc.setFont(FONT, 'normal').setFontSize(SIZES.SMALL).setTextColor(INK_FAINT);
  doc.text('0', px, py + ph + 10);
  doc.text(winAnsi(ctx.fmt.number(horizon)), px + pw, py + ph + 10, { align: 'right' });
  doc.text(winAnsi(timeAxisLabel(ctx.t, model.meta)), px + pw / 2, py + ph + 10, { align: 'center' });
  chartFactors(model)
    .slice(0, legend.length)
    .forEach((f, i) => {
      const values = run.result.values[f.id];
      if (!values?.length) return;
      const every = Math.max(1, Math.ceil(values.length / 300));
      const pts = chartShares(values, f)
        .map((s, j) => [px + (times[j] / horizon) * pw, py + (1 - s) * ph] as const)
        .filter((_, j) => j % every === 0 || j === values.length - 1);
      doc.setDrawColor(chartLegendColor(i)).setLineWidth(1.4);
      doc.lines(pts.slice(1).map((p, j) => [p[0] - pts[j][0], p[1] - pts[j][1]]), pts[0][0], pts[0][1], [1, 1], 'S');
    });
  let y = py + ph + 22;
  legend.forEach((line, i) => {
    doc.setFillColor(chartLegendColor(i)).rect(px, y - 4.6, 5, 5, 'F');
    doc.setFont(FONT, 'bold').setFontSize(SIZES.SMALL).setTextColor(chartLegendColor(i));
    doc.text(doc.splitTextToSize(winAnsi(line), pw - 9)[0] as string, px + 9, y);
    y += lh;
  });
}

function futures(doc: jsPDF, page: CarouselPage, box: PdfBox) {
  const names = page.names ?? [];
  const gap = 5;
  const w = (box.w - gap) / 2;
  const h = Math.min((box.h - gap) / 2, w * 0.6);
  const top = box.y + (box.h - 2 * h - gap) / 2;
  QUADRANTS.forEach((_, i) => {
    const b = { x: box.x + (i % 2) * (w + gap), y: top + Math.floor(i / 2) * (h + gap), w, h };
    doc.setFillColor(CARD).setDrawColor(LINE).setLineWidth(0.4).roundedRect(b.x, b.y, b.w, b.h, 4, 4, 'FD');
    doc.setFont(FONT, 'bold').setFontSize(SIZES.SMALL).setTextColor(BRAND);
    doc.text(`Q${i + 1}`, b.x + 7, b.y + 15);
    para(doc, names[i] ?? '', b.x + 7, b.y + 22, b.w - 14, SIZES.SMALL, INK, true);
  });
}

export async function downloadCarouselPdf(model: ScenarioModel, slides: Slide[], ctx: SlideContext) {
  const pages = carouselPages(model, slides, ctx.data, ctx.t, ctx.fmt);
  const locale = useLocale.getState().locale;
  const { polarityNotation } = usePreferences.getState();
  const style = { ...DEFAULT_EXPORT_STYLE, theme: 'light' as const, shadows: false, copyright: false };
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [PAGE_W, PAGE_H], compress: true });
  const title = winAnsi(model.meta.title);
  doc.setProperties({ title, subject: title, creator: SOFTWARE, author: SOFTWARE, keywords: COPYRIGHT });
  // svg2pdf reads styles from the live document, so the SVG waits off screen while it is drawn.
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:0;height:0;overflow:hidden';
  document.body.appendChild(host);
  const tw = PAGE_W - 2 * M;
  try {
    for (const [i, page] of pages.entries()) {
      if (i > 0) doc.addPage([PAGE_W, PAGE_H], 'portrait');
      doc.setFillColor(BRAND).rect(M, M - 6, 24, 2.4, 'F');
      let y: number;
      if (page.kind === 'cover') {
        y = para(doc, page.title, M, PAGE_H * 0.28, tw, SIZES.COVER, INK, true) + 6;
        for (const p of page.body) y = para(doc, p, M, y + 9, tw, SIZES.LEAD, INK_SOFT);
        // A large arrow: swipe on.
        doc.setDrawColor(BRAND).setLineWidth(2.4);
        const ay = Math.min(y + 26, PAGE_H - FOOT - 20);
        doc.line(M, ay, M + 40, ay).line(M + 30, ay - 9, M + 40, ay).line(M + 30, ay + 9, M + 40, ay);
      } else {
        // Header: the model title.
        doc.setFont(FONT, 'normal').setFontSize(SIZES.CHROME).setTextColor(INK_FAINT);
        doc.text(doc.splitTextToSize(title, tw - 30)[0] as string, M + 30, M - 3.6);
        const size = PICTURE.includes(page.kind) ? SIZES.BODY : SIZES.LEAD;
        y = para(doc, page.title, M, M + 14, tw, SIZES.TITLE, INK, true);
        for (const [j, p] of page.body.entries()) y = para(doc, p, M, y + (j === 0 ? 9 : 6), tw, size, INK_SOFT);
        const box = { x: M, y: y + 12, w: tw, h: PAGE_H - FOOT - 8 - (y + 12) };
        if (page.kind && DIAGRAM.includes(page.kind) && box.h > 40) {
          const visible = new Set(page.factorIds ?? model.factors.map((f) => f.id));
          const hidden = new Set(model.factors.filter((f) => !visible.has(f.id)).map((f) => f.id));
          const { svg, width, height } = modelToSvg(model, polarityNotation, style, undefined, { hidden, title: false, loop: page.loopKey, crop: page.crop });
          const scale = Math.min(box.w / width, box.h / height);
          const dw = width * scale;
          const dh = height * scale;
          const el = document.importNode(new DOMParser().parseFromString(svgForPdf(svg), 'image/svg+xml').documentElement, true);
          host.replaceChildren(el);
          await svg2pdf(el, doc, { x: box.x + (box.w - dw) / 2, y: box.y + (box.h - dh) / 2, width: dw, height: dh });
        } else if (page.kind === 'run' && box.h > 60) chart(doc, model, page, box, ctx);
        else if (page.kind === 'futures' && box.h > 60) futures(doc, page, box);
      }
      // The credit on every page; on the closing page large, under the takeaway.
      if (page.kind === 'closing') drawCredit(doc, locale, FOOT + 30, SIZES.SMALL);
      else drawCredit(doc, locale, 12, SIZES.CHROME);
      doc.setFont(FONT, 'normal').setFontSize(SIZES.CHROME).setTextColor(INK_FAINT);
      doc.text(`${i + 1}/${pages.length}`, PAGE_W - M, PAGE_H - 12, { align: 'right' });
    }
  } finally {
    host.remove();
  }
  save(doc.output('blob'), carouselFileName(model));
}

export const carouselFileName = (model: ScenarioModel) => fileName(model, 'pdf').replace(/\.pdf$/, '-carousel.pdf');
