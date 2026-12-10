import type { jsPDF } from 'jspdf';
import { FORCE_KINDS, QUADRANTS, type Quadrant, type ScenarioModel, STEEP } from '../engine/types';
import type { Formatter, MessageKey, Translate } from '../i18n';
import { shownSignposts, signpostWatch } from '../components/Signposts';
import { RADAR_R, radarMarks, sectorAngle } from './forces';
import { chartFactors, chartShares, type PresentationData, type Slide } from './presentationSlides';
import { FONT, winAnsi } from './pdfText';
import { timeAxisLabel } from './timeReading';
import type { PdfBox } from './pdfCredit';

/**
 * The bodies of the presentation PDF's slides that are not the diagram (B-129): the driving forces' radar, a run's
 * chart, the four scenarios, their signposts, the wind tunnel and the conclusion. Each is drawn with jsPDF's own
 * lines and text inside the box the page leaves between its header and its title, so the words stay real text.
 */

export interface SlideContext {
  data: PresentationData;
  t: Translate;
  fmt: Formatter;
}

const INK = '#1B1A17';
const INK_SOFT = '#524C42';
const INK_FAINT = '#8A8378';
const LINE = '#CFC6B8';
const CARD = '#F6F2EC';
const BRAND = '#F37A21';
const GOOD = '#2E7D4F';
const BAD = '#B3261E';
/** Line colours for a run's chart, one per charted variable. */
const SERIES = ['#F37A21', '#7E00FF', '#1E88A8', '#2E7D4F', '#B3261E', '#8A6D00', '#C2185B', '#455A64'];
const PT = 25.4 / 72;

/** Draws `text` wrapped to `w`, starting at the baseline `y`; returns the y below its last line. */
function para(doc: jsPDF, text: string, x: number, y: number, w: number, size: number, color: string, bold = false, maxLines = 99): number {
  doc.setFont(FONT, bold ? 'bold' : 'normal').setFontSize(size).setTextColor(color);
  const lines = (doc.splitTextToSize(winAnsi(text), w) as string[]).slice(0, maxLines);
  if (lines.length === 0) return y;
  const lh = size * PT * 1.25;
  doc.text(lines, x, y, { lineHeightFactor: 1.25 });
  return y + lines.length * lh;
}

function radar(doc: jsPDF, model: ScenarioModel, box: PdfBox, t: Translate) {
  const forces = model.forces ?? [];
  const legendH = 8;
  const R = Math.min(box.w / 2 - 50, (box.h - legendH) / 2 - 8);
  const k = R / RADAR_R;
  const cx = box.x + box.w / 2;
  const cy = box.y + (box.h - legendH) / 2;
  doc.setDrawColor(LINE).setLineWidth(0.3);
  for (const r of [1, 0.64, 0.28]) doc.circle(cx, cy, R * r, 'S');
  STEEP.forEach((c, i) => {
    const a = sectorAngle(i);
    doc.line(cx, cy, cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    const mid = (sectorAngle(i) + sectorAngle(i + 1)) / 2;
    const cos = Math.cos(mid);
    const sin = Math.sin(mid);
    doc.setFont(FONT, 'bold').setFontSize(10).setTextColor(INK_SOFT);
    doc.text(winAnsi(t(`forces.category.${c}` as MessageKey)), cx + cos * (R + 3), cy + sin * (R + 3) + (sin > 0.9 ? 3 : 1.2), {
      align: cos > 0.3 ? 'left' : cos < -0.3 ? 'right' : 'center',
    });
  });
  for (const { force, x, y } of radarMarks(forces)) {
    const px = cx + x * k;
    const py = cy + y * k;
    doc.setFillColor(INK_SOFT);
    if (force.kind === 'predetermined') doc.circle(px, py, 1.4, 'F');
    else doc.lines([[1.8, 1.8], [-1.8, 1.8], [-1.8, -1.8]], px, py - 1.8, [1, 1], 'F', true);
    doc.setFont(FONT, 'normal').setFontSize(8).setTextColor(INK);
    doc.text(winAnsi(force.name.trim() || t('forces.unnamed')), px + 2.6, py + 1);
  }
  // Legend: what the two marks mean, and that the centre is the highest impact.
  const ly = box.y + box.h - 2;
  doc.setFont(FONT, 'normal').setFontSize(9).setTextColor(INK_FAINT);
  const parts = [...FORCE_KINDS.map((kind) => t(`forces.kind.${kind}`)), t('forces.legend.centre')];
  const widths = parts.map((p) => doc.getTextWidth(winAnsi(p)) + 8);
  let x = cx - widths.reduce((a, b) => a + b, 0) / 2;
  parts.forEach((p, i) => {
    if (i < FORCE_KINDS.length) {
      doc.setFillColor(INK_SOFT);
      if (FORCE_KINDS[i] === 'predetermined') doc.circle(x + 1.2, ly - 1.1, 1.1, 'F');
      else doc.lines([[1.3, 1.3], [-1.3, 1.3], [-1.3, -1.3]], x + 1.2, ly - 2.4, [1, 1], 'F', true);
    }
    doc.text(winAnsi(p), x + (i < FORCE_KINDS.length ? 3.6 : 0), ly);
    x += widths[i];
  });
}

function chart(doc: jsPDF, model: ScenarioModel, box: PdfBox, slide: Slide, ctx: SlideContext) {
  const run = ctx.data.runs[slide.run ?? 0];
  if (!run) return;
  const factors = chartFactors(model);
  const labelW = 52;
  const px = box.x + 8;
  const pw = box.w - 8 - labelW;
  const py = box.y + 2;
  const ph = box.h - 12;
  const { times } = run.result;
  const horizon = model.meta.horizon || times.at(-1) || 1;
  doc.setDrawColor(LINE).setLineWidth(0.3);
  doc.line(px, py + ph, px + pw, py + ph);
  doc.line(px, py, px, py + ph);
  doc.setFont(FONT, 'normal').setFontSize(9).setTextColor(INK_FAINT);
  for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    const x = px + u * pw;
    doc.line(x, py + ph, x, py + ph + 1.2);
    doc.text(winAnsi(ctx.fmt.number(Math.round(u * horizon))), x, py + ph + 5, { align: 'center' });
  }
  doc.text(winAnsi(timeAxisLabel(ctx.t, model.meta)), px + pw, py + ph + 9.5, { align: 'right' });
  const tips: { y: number; label: string; color: string }[] = [];
  factors.forEach((f, i) => {
    const values = run.result.values[f.id];
    if (!values?.length) return;
    const shares = chartShares(values, f);
    const color = SERIES[i % SERIES.length];
    const every = Math.max(1, Math.ceil(values.length / 300));
    const pts = shares
      .map((s, j) => [px + (times[j] / horizon) * pw, py + (1 - s) * ph] as const)
      .filter((_, j) => j % every === 0 || j === values.length - 1);
    doc.setDrawColor(color).setLineWidth(0.7);
    doc.lines(pts.slice(1).map((p, j) => [p[0] - pts[j][0], p[1] - pts[j][1]]), pts[0][0], pts[0][1], [1, 1], 'S');
    const end = values.at(-1)!;
    tips.push({ y: pts.at(-1)![1], label: `${f.label} ${ctx.fmt.number(end, { maximumFractionDigits: Math.abs(end) < 10 ? 1 : 0 })}${f.unit ? ` ${f.unit}` : ''}`, color });
  });
  // Tip labels pushed apart so lines that end close together stay readable.
  tips.sort((a, b) => a.y - b.y);
  for (let i = 1; i < tips.length; i++) tips[i].y = Math.max(tips[i].y, tips[i - 1].y + 4.2);
  doc.setFont(FONT, 'bold').setFontSize(9);
  for (const tip of tips) {
    doc.setTextColor(tip.color);
    doc.text(doc.splitTextToSize(winAnsi(tip.label), labelW - 4)[0] as string, px + pw + 2.5, Math.min(tip.y + 1.2, py + ph + 1));
  }
}

/** The four quadrants as a 2 x 2 grid: q1 top left, q2 top right, q3 bottom left, q4 bottom right. */
function grid(box: PdfBox, qs: Quadrant[]): Map<Quadrant, PdfBox> {
  const gap = 4;
  const cols = qs.length === 1 ? 1 : 2;
  const rows = Math.ceil(qs.length / cols);
  const w = (box.w - gap * (cols - 1)) / cols;
  const h = (box.h - gap * (rows - 1)) / rows;
  return new Map(qs.map((q, i) => [q, { x: box.x + (i % cols) * (w + gap), y: box.y + Math.floor(i / cols) * (h + gap), w, h }]));
}

function card(doc: jsPDF, b: PdfBox) {
  doc.setFillColor(CARD).setDrawColor(LINE).setLineWidth(0.3);
  doc.roundedRect(b.x, b.y, b.w, b.h, 2.5, 2.5, 'FD');
}

function futures(doc: jsPDF, model: ScenarioModel, box: PdfBox) {
  const m = model.scenarioMatrix;
  if (!m) return;
  const name = (id: string) => model.factors.find((f) => f.id === id)?.label ?? id;
  const inner = { x: box.x + 12, y: box.y, w: box.w - 12, h: box.h - 7 };
  for (const [q, b] of grid(inner, QUADRANTS)) {
    card(doc, b);
    const i = QUADRANTS.indexOf(q);
    doc.setFont(FONT, 'bold').setFontSize(8).setTextColor(BRAND);
    doc.text(`Q${i + 1}`, b.x + 4, b.y + 6);
    const y = para(doc, m.scenarios[q].name || `Q${i + 1}`, b.x + 12, b.y + 6.2, b.w - 16, 13, INK, true, 2);
    const lines = Math.max(1, Math.floor((b.y + b.h - y - 2) / (11 * PT * 1.25)));
    para(doc, m.scenarios[q].narrative, b.x + 4, y + 1.5, b.w - 8, 11, INK_SOFT, false, lines);
  }
  // The axes: x along the foot, y up the left side, each from its low pole to its high pole.
  doc.setFont(FONT, 'normal').setFontSize(9).setTextColor(INK_FAINT);
  const fy = box.y + box.h - 1.5;
  doc.text(winAnsi(m.x.lowLabel), inner.x, fy);
  doc.text(winAnsi(m.x.highLabel), inner.x + inner.w, fy, { align: 'right' });
  doc.setFont(FONT, 'bold').text(winAnsi(`${name(m.x.factorId)} ->`), inner.x + inner.w / 2, fy, { align: 'center' });
  const lx = box.x + 6;
  doc.setFont(FONT, 'normal');
  doc.text(winAnsi(m.y.lowLabel), lx, inner.y + inner.h, { angle: 90 });
  doc.text(winAnsi(m.y.highLabel), lx, inner.y + doc.getTextWidth(winAnsi(m.y.highLabel)), { angle: 90 });
  doc.setFont(FONT, 'bold');
  const yl = winAnsi(`${name(m.y.factorId)} ->`);
  doc.text(yl, lx, inner.y + inner.h / 2 + doc.getTextWidth(yl) / 2, { angle: 90 });
}

function signposts(doc: jsPDF, model: ScenarioModel, box: PdfBox, slide: Slide, ctx: SlideContext) {
  const m = model.scenarioMatrix;
  if (!m) return;
  for (const [q, b] of grid(box, slide.quadrants ?? [])) {
    card(doc, b);
    let y = para(doc, m.scenarios[q].name || `Q${QUADRANTS.indexOf(q) + 1}`, b.x + 4, b.y + 6.2, b.w - 8, 13, INK, true, 1) + 1;
    for (const s of shownSignposts(m.scenarios[q].signposts)) {
      if (y > b.y + b.h - 4) break;
      const watch = signpostWatch(s, model.factors, ctx.t, ctx.fmt);
      const text = [s.text.trim(), watch].filter(Boolean).join(' · ');
      doc.setFillColor(BRAND).circle(b.x + 5, y - 1.3, 0.8, 'F');
      y = para(doc, text, b.x + 8, y, b.w - 12, 11, INK_SOFT, false, 3) + 0.8;
    }
  }
}

function tunnel(doc: jsPDF, model: ScenarioModel, box: PdfBox, ctx: SlideContext) {
  const m = model.scenarioMatrix;
  const result = ctx.data.tunnel;
  if (!m || !result) return;
  const { t } = ctx;
  const strategies = model.scenarios;
  const firstW = Math.min(70, box.w * 0.28);
  const colW = (box.w - firstW) / Math.max(1, strategies.length);
  const rowH = Math.min(18, box.h / (QUADRANTS.length + 2));
  let y = box.y;
  const head = (text: string, x: number, w: number) => para(doc, text, x + 2, y + 5, w - 4, 10, INK_SOFT, true, 2);
  head(t('tunnel.table.scenario'), box.x, firstW);
  strategies.forEach((s, i) => head(s.name, box.x + firstW + i * colW, colW));
  y += rowH;
  doc.setDrawColor(LINE).setLineWidth(0.5).line(box.x, y - 1.5, box.x + box.w, y - 1.5);
  const symbol = (r: number) => ({ 2: '++', 1: '+', 0: '0', [-1]: '–', [-2]: '––' })[r] ?? '0';
  const colour = (r: number) => (r > 0 ? GOOD : r < 0 ? BAD : INK_FAINT);
  QUADRANTS.forEach((q, qi) => {
    para(doc, m.scenarios[q].name || `Q${qi + 1}`, box.x + 2, y + 4, firstW - 4, 11, INK, true, 2);
    strategies.forEach((s, i) => {
      const cell = result.cells.find((c) => c.quadrant === q && c.strategyId === s.id);
      if (!cell) return;
      const x = box.x + firstW + i * colW + 2;
      doc.setFont(FONT, 'bold').setFontSize(13).setTextColor(colour(cell.rating));
      doc.text(symbol(cell.rating), x, y + 4.5);
      doc.setFont(FONT, 'normal').setFontSize(10).setTextColor(INK_SOFT);
      doc.text(winAnsi(t(`rating.${cell.rating}` as MessageKey)), x + 10, y + 4.3);
    });
    y += rowH;
    doc.setDrawColor(LINE).setLineWidth(0.2).line(box.x, y - 1.5, box.x + box.w, y - 1.5);
  });
  para(doc, t('tunnel.table.robustness'), box.x + 2, y + 4, firstW - 4, 11, INK, true, 1);
  strategies.forEach((s, i) => {
    const r = result.robustness[s.id];
    doc.setFont(FONT, 'bold').setFontSize(11).setTextColor(r === 'robust' ? GOOD : r === 'fragile' ? INK_SOFT : BAD);
    doc.text(winAnsi(t(`robust.${r}` as MessageKey)), box.x + firstW + i * colW + 2, y + 4);
  });
}

function conclusion(doc: jsPDF, box: PdfBox, slide: Slide) {
  let y = box.y + 8;
  for (const p of slide.points ?? []) {
    if (y > box.y + box.h - 4) break;
    doc.setFillColor(BRAND).circle(box.x + 4, y - 1.6, 1.1, 'F');
    y = para(doc, p, box.x + 9, y, box.w - 12, 15, INK, false, 3) + 3.5;
  }
}

/** Draws a slide's body inside `box`; the diagram slides (build, map, loop) are drawn by the caller. */
export function drawSlideBody(doc: jsPDF, model: ScenarioModel, slide: Slide, box: PdfBox, ctx: SlideContext) {
  if (slide.kind === 'forces') radar(doc, model, box, ctx.t);
  else if (slide.kind === 'run') chart(doc, model, box, slide, ctx);
  else if (slide.kind === 'futures') futures(doc, model, box);
  else if (slide.kind === 'signposts') signposts(doc, model, box, slide, ctx);
  else if (slide.kind === 'tunnel') tunnel(doc, model, box, ctx);
  else if (slide.kind === 'conclusion') conclusion(doc, box, slide);
}
