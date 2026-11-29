import { arcGeometry, assignPorts, CARD_H, CARD_W, loopMarker, type LoopMarker, type Point } from '../canvas/geometry';
import { engineFor } from '../engine/engine';
import type { ScenarioModel } from '../engine/types';
import { type PolarityNotation, polaritySymbol, usePreferences } from './preferences';
import { tintHex } from './tints';

/**
 * The causal loop diagram as an image that opens anywhere: a slide, a document, a browser. It is drawn from the
 * model itself (not copied from the screen) in the studio's light colours, so the file looks the same whatever
 * theme or zoom the studio was in. Every variable, arrow, polarity, delay mark, loop marker and text box is in it.
 */

const C = {
  paper: '#FBF9F6',
  surface: '#FFFFFF',
  border: '#CFC6B8',
  ink: '#1B1A17',
  inkSoft: '#524C42',
  inkFaint: '#8A8378',
  R: '#F37A21',
  B: '#7E00FF',
};
const FONT = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const PAD = 48;
const TITLE_H = 56;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v: number) => (Math.round(v * 10) / 10).toString();

/** Breaks text into lines of about `chars` characters, at most `max` lines, the last one cut with an ellipsis. */
export function wrapText(text: string, chars: number, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + ' ' + word).length > chars) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  kept[max - 1] = `${kept[max - 1].slice(0, chars - 1).trimEnd()}…`;
  return kept;
}

/** Markdown in a text box, reduced to its words. */
const plain = (md: string) => md.replace(/[*_`#>]+/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');

function markerSvg(m: LoopMarker): string {
  const color = C[m.type];
  const r = 12.5;
  const a0 = (-60 * Math.PI) / 180;
  const a1 = (-120 * Math.PI) / 180 + 2 * Math.PI;
  const p0 = { x: r * Math.cos(a0), y: r * Math.sin(a0) };
  const p1 = { x: r * Math.cos(a1), y: r * Math.sin(a1) };
  const tangent = (a1 * 180) / Math.PI + 90;
  return `<g transform="translate(${n(m.point.x)} ${n(m.point.y)})">
<circle r="${r + 5}" fill="${C.surface}" fill-opacity="0.92"/>
<g${m.clockwise ? '' : ' transform="scale(-1 1)"'}><path d="M ${n(p0.x)} ${n(p0.y)} A ${r} ${r} 0 1 1 ${n(p1.x)} ${n(p1.y)}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>
<polygon points="0,0 -6,-3.5 -6,3.5" fill="${color}" transform="translate(${n(p1.x)} ${n(p1.y)}) rotate(${n(tangent)})"/></g>
<text text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="${color}">${esc(m.code)}</text>
</g>`;
}

export function modelToSvg(model: ScenarioModel, notation: PolarityNotation = 'sd'): { svg: string; width: number; height: number } {
  const byId = new Map(model.factors.map((f) => [f.id, f]));
  const ports = assignPorts(model);
  const arcs = model.links.flatMap((l) => {
    const s = byId.get(l.source);
    const t = byId.get(l.target);
    const lp = ports.get(l.id);
    return s && t && lp ? [{ l, geo: arcGeometry(l, s, t, lp) }] : [];
  });
  const markers = engineFor(model)
    .loops(model)
    .flatMap((loop) => loopMarker(model, loop) ?? []);
  const notes = (model.notes ?? []).map((note) => {
    const lines = wrapText(plain(note.text), Math.max(12, Math.floor((note.width - 24) / 6.6)), 12);
    return { note, lines, height: 16 + lines.length * 17 };
  });

  // The picture's edges: cards, arrow middles and ends, markers and text boxes, plus a margin.
  const pts: Point[] = [
    ...model.factors.flatMap((f) => [f.position, { x: f.position.x + CARD_W, y: f.position.y + CARD_H }]),
    ...arcs.flatMap(({ geo }) => [geo.mid, geo.polarityPos, geo.start, geo.end]),
    ...markers.flatMap((m) => [
      { x: m.point.x - 18, y: m.point.y - 18 },
      { x: m.point.x + 18, y: m.point.y + 18 },
    ]),
    ...notes.flatMap(({ note, height }) => [note.position, { x: note.position.x + note.width, y: note.position.y + height }]),
  ];
  if (pts.length === 0) pts.push({ x: 0, y: 0 }, { x: CARD_W, y: CARD_H });
  const minX = Math.min(...pts.map((p) => p.x)) - PAD;
  const minY = Math.min(...pts.map((p) => p.y)) - PAD - TITLE_H;
  const width = Math.ceil(Math.max(...pts.map((p) => p.x)) + PAD - minX);
  const height = Math.ceil(Math.max(...pts.map((p) => p.y)) + PAD - minY);

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${n(minX)} ${n(minY)} ${width} ${height}" font-family="${esc(FONT)}">`,
    `<title>${esc(model.meta.title)}</title>`,
    `<rect x="${n(minX)}" y="${n(minY)}" width="${width}" height="${height}" fill="${C.paper}"/>`,
    `<text x="${n(minX + PAD)}" y="${n(minY + PAD)}" font-size="22" font-weight="600" fill="${C.ink}">${esc(model.meta.title)}</text>`,
  );

  for (const { note, lines, height: h } of notes) {
    const tint = tintHex(note.tint);
    out.push(
      `<rect x="${note.position.x}" y="${note.position.y}" width="${note.width}" height="${h}" rx="10" fill="${tint?.fill ?? C.surface}" stroke="${tint?.line ?? C.border}"${tint ? '' : ' stroke-dasharray="4 3"'}/>`,
      ...lines.map(
        (line, i) =>
          `<text x="${note.position.x + 12}" y="${note.position.y + 22 + i * 17}" font-size="13" fill="${C.inkSoft}">${esc(line)}</text>`,
      ),
    );
  }

  for (const f of model.factors) {
    const tint = tintHex(f.tint);
    const { x, y } = f.position;
    const lines = wrapText(f.label, 21, 2);
    out.push(
      `<g data-factor="${esc(f.id)}">`,
      `<rect x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" rx="14" fill="${tint?.fill ?? C.surface}" stroke="${tint?.line ?? C.border}"/>`,
      ...lines.map(
        (line, i) =>
          `<text x="${x + CARD_W / 2}" y="${y + CARD_H / 2 + (i - (lines.length - 1) / 2) * 17}" text-anchor="middle" dominant-baseline="central" font-size="14" font-weight="600" fill="${C.ink}">${esc(line)}</text>`,
      ),
      '</g>',
    );
  }

  for (const { l, geo } of arcs) {
    const deg = (geo.arrowAngleRad * 180) / Math.PI;
    const marks = l.delay === 'instant' ? 0 : l.delay === 'short' ? 2 : 3;
    out.push(
      `<g data-link="${esc(l.id)}">`,
      `<path d="${geo.pathD}" fill="none" stroke="${C.inkSoft}" stroke-width="1.8" stroke-linecap="round"${l.polarity === -1 ? ' stroke-dasharray="7 5"' : ''}/>`,
      `<polygon points="0,0 -11,-5.5 -11,5.5" fill="${C.inkSoft}" transform="translate(${n(geo.end.x)} ${n(geo.end.y)}) rotate(${n(deg)})"/>`,
    );
    if (marks > 0) {
      out.push(`<g transform="translate(${n(geo.delayPos.x)} ${n(geo.delayPos.y)}) rotate(${n(geo.delayAngleDeg)})">`);
      for (let i = 0; i < marks; i++) {
        const lx = n((i - (marks - 1) / 2) * 4.5);
        out.push(`<line x1="${lx}" x2="${lx}" y1="-7" y2="7" stroke="${C.inkSoft}" stroke-width="2" stroke-linecap="round"/>`);
      }
      out.push('</g>');
    }
    out.push(
      `<g transform="translate(${n(geo.polarityPos.x)} ${n(geo.polarityPos.y)})"><circle r="8.5" fill="${C.surface}" stroke="${C.inkSoft}" stroke-width="1.4"/>`,
      `<text text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="700" fill="${C.inkSoft}" y="0.5">${polaritySymbol(l.polarity, notation)}</text></g>`,
      '</g>',
    );
  }

  for (const m of markers) out.push(markerSvg(m));
  out.push('</svg>');
  return { svg: out.join('\n'), width, height };
}

const fileName = (model: ScenarioModel, ext: string) =>
  `${model.meta.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'model'}.${ext}`;

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSvg(model: ScenarioModel) {
  save(new Blob([modelToSvg(model, usePreferences.getState().polarityNotation).svg], { type: 'image/svg+xml' }), fileName(model, 'svg'));
}

/** The same picture as a PNG at twice its size, sharp on a projector or a high-resolution screen. */
export async function downloadPng(model: ScenarioModel, scale = 2) {
  const { svg, width, height } = modelToSvg(model, usePreferences.getState().polarityNotation);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (blob) save(blob, fileName(model, 'png'));
}
