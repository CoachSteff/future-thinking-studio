import type { jsPDF } from 'jspdf';
import { type Locale, translate } from '../i18n';
import { FONT, winAnsi } from './pdfText';

/** A box on a PDF page, in the document's units (mm). */
export interface PdfBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const SIZE = 7;
const PT = 25.4 / 72;

/**
 * The studio's credit, small and centred at the foot of the current page, on the same line as the copyright and the
 * page number. Every PDF the studio makes calls this once per page. Returns the box the line fills.
 */
export function drawCredit(
  doc: jsPDF,
  locale: Locale,
  fromBottom = 6,
  /** The carousel (B-133) sets it in its own size, font and colour. */
  style: { size?: number; font?: string; fontStyle?: string; color?: string } = {},
): PdfBox {
  const { size = SIZE, font = FONT, fontStyle = 'normal', color = '#8A8378' } = style;
  const text = font === FONT ? winAnsi(translate(locale, 'present.credit')) : translate(locale, 'present.credit');
  const pageW = doc.internal.pageSize.getWidth();
  const baseline = doc.internal.pageSize.getHeight() - fromBottom;
  doc.setFont(font, fontStyle).setFontSize(size).setTextColor(color);
  doc.text(text, pageW / 2, baseline, { align: 'center' });
  const w = doc.getTextWidth(text);
  // Helvetica's ascender and descender, about 0.72 and 0.21 of the size.
  return { x: (pageW - w) / 2, y: baseline - 0.72 * size * PT, w, h: 0.93 * size * PT };
}
