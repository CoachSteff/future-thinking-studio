import { jsPDF } from 'jspdf';
import { svg2pdf } from 'svg2pdf.js';
import type { ScenarioModel } from '../engine/types';
import { useLocale } from '../i18n';
import { COPYRIGHT, fileName, modelToSvg, save, SOFTWARE } from './exportImage';
import { drawCredit } from './pdfCredit';
import { drawSlideBody, type SlideContext } from './pdfSlides';
import { FONT, svgForPdf, winAnsi } from './pdfText';
import { DEFAULT_EXPORT_STYLE, usePreferences } from './preferences';
import type { Slide } from './presentationSlides';

/**
 * The presentation as a PDF: one landscape A4 page per slide of `presentationSlides` (B-129), the diagram as far as
 * built at that step (drawn like the light PNG export) or the slide's own picture (radar, chart, scenarios, wind
 * tunnel, conclusion), the step's title and explanation, the model title, the page number and the copyright line.
 * Everything is drawn in the browser as vectors and real text, so the words can be selected and searched.
 * This module is loaded only when someone asks for a PDF, so the PDF library stays out of the main bundle.
 */

export interface PdfSlide {
  /** Absent: a diagram slide. */
  kind?: Slide['kind'];
  title: string;
  note: string;
  /** The variables shown at this step. */
  factorIds?: string[];
  /** A loop slide's loop, drawn highlighted. */
  loopKey?: string;
}

const W = 297;
const H = 210;
const M = 14;
const INK = '#1B1A17';
const INK_SOFT = '#524C42';
const INK_FAINT = '#8A8378';
/** The slides that show the diagram. */
const DIAGRAM: Slide['kind'][] = ['build', 'map', 'loop'];

export async function downloadPresentationPdf(
  model: ScenarioModel,
  slides: PdfSlide[],
  pageLabel: (n: number, total: number) => string,
  /** What the slides other than the diagram need to be drawn. */
  ctx?: SlideContext,
) {
  const { polarityNotation } = usePreferences.getState();
  const style = { ...DEFAULT_EXPORT_STYLE, theme: 'light' as const, shadows: false, copyright: false };
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const title = winAnsi(model.meta.title);
  doc.setProperties({ title, subject: title, creator: SOFTWARE, author: SOFTWARE, keywords: COPYRIGHT });
  // svg2pdf reads styles from the live document, so the SVG waits off screen while it is drawn.
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:0;height:0;overflow:hidden';
  document.body.appendChild(host);
  try {
    for (const [i, slide] of slides.entries()) {
      if (i > 0) doc.addPage('a4', 'landscape');
      const visible = new Set(slide.factorIds ?? model.factors.map((f) => f.id));
      const hidden = new Set(model.factors.filter((f) => !visible.has(f.id)).map((f) => f.id));

      // Header: the model title.
      doc.setFont(FONT, 'normal').setFontSize(10).setTextColor(INK_FAINT);
      doc.text(title, M, M + 2);

      // The step's words, measured first so the diagram takes the room that is left.
      doc.setFont(FONT, 'normal').setFontSize(12);
      const noteLines: string[] = doc.splitTextToSize(winAnsi(slide.note), W - 2 * M);
      doc.setFont(FONT, 'bold').setFontSize(18);
      const titleLines: string[] = doc.splitTextToSize(winAnsi(slide.title), W - 2 * M);
      const footY = H - 9;
      const textH = titleLines.length * 7.6 + 2 + noteLines.length * 5.4;
      const textTop = footY - 8 - textH;

      // The diagram, scaled to fit between header and text, in the same frame on every page.
      const boxTop = M + 6;
      const boxH = textTop - 6 - boxTop;
      const boxW = W - 2 * M;
      if (slide.kind && !DIAGRAM.includes(slide.kind)) {
        if (ctx) drawSlideBody(doc, model, slide as Slide, { x: M, y: boxTop, w: boxW, h: boxH }, ctx);
      } else {
        const { svg, width, height } = modelToSvg(model, polarityNotation, style, undefined, { hidden, title: false, loop: slide.loopKey });
        const scale = Math.min(boxW / width, boxH / height);
        const dw = width * scale;
        const dh = height * scale;
        const el = document.importNode(new DOMParser().parseFromString(svgForPdf(svg), 'image/svg+xml').documentElement, true);
        host.replaceChildren(el);
        await svg2pdf(el, doc, { x: M + (boxW - dw) / 2, y: boxTop + (boxH - dh) / 2, width: dw, height: dh });
      }

      doc.setDrawColor('#CFC6B8').setLineWidth(0.3).line(M, textTop - 4, W - M, textTop - 4);
      doc.setFont(FONT, 'bold').setFontSize(18).setTextColor(INK);
      doc.text(titleLines, M, textTop + 5.5, { lineHeightFactor: 1.2 });
      doc.setFont(FONT, 'normal').setFontSize(12).setTextColor(INK_SOFT);
      doc.text(noteLines, M, textTop + titleLines.length * 7.6 + 6.5, { lineHeightFactor: 1.27 });

      // Footer: copyright and page number.
      doc.setFont(FONT, 'normal').setFontSize(8.5).setTextColor(INK_FAINT);
      doc.text(winAnsi(COPYRIGHT), M, footY + 3);
      doc.text(winAnsi(pageLabel(i + 1, slides.length)), W - M, footY + 3, { align: 'right' });
      drawCredit(doc, useLocale.getState().locale);
    }
  } finally {
    host.remove();
  }
  save(doc.output('blob'), fileName(model, 'pdf'));
}
