import { arcGeometry, assignPorts, CARD_H, CARD_W, loopMarker, type LoopMarker, type Point } from '../canvas/geometry';
import { engineFor } from '../engine/engine';
import type { ScenarioModel } from '../engine/types';
import { DEFAULT_EXPORT_STYLE, type ExportStyle, type PolarityNotation, polaritySymbol, usePreferences } from './preferences';
import { tintHex } from './tints';

/**
 * The causal loop diagram as an image that opens anywhere: a slide, a document, a browser. It is drawn from the
 * model itself (not copied from the screen), on a transparent background, in the light or dark colours of its
 * export style, so the file looks the same whatever theme or zoom the studio was in. Every variable, arrow,
 * polarity, delay mark, loop marker and text box is in it, plus the copyright line unless the style leaves it out.
 */

const PALETTES = {
  light: { surface: '#FFFFFF', border: '#CFC6B8', ink: '#1B1A17', inkSoft: '#524C42', inkFaint: '#8A8378', R: '#F37A21', B: '#7E00FF', shadow: 'rgba(27,26,23,0.16)' },
  dark: { surface: '#474747', border: '#6E6E6E', ink: '#FBF9F6', inkSoft: '#C2BDB6', inkFaint: '#9E978D', R: '#F6913F', B: '#B98AFF', shadow: 'rgba(0,0,0,0.45)' },
};
export type Palette = (typeof PALETTES)['light'];
export const DARK_PALETTE: Palette = PALETTES.dark;

export const COPYRIGHT = 'Future Thinking Studio © CoachSteff.live';
export const SOFTWARE = 'Future Thinking Studio';
const SOURCE = 'https://futurethinkingstudio.coachsteff.live';
const FOOT_H = 28;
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

function markerSvg(m: LoopMarker, C: Palette): string {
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

export function modelToSvg(
  model: ScenarioModel,
  notation: PolarityNotation = 'sd',
  style: ExportStyle = DEFAULT_EXPORT_STYLE,
  date = new Date().toISOString().slice(0, 10),
  /**
   * `hidden` leaves variables (and their arrows and loops) out while the frame stays that of the whole diagram;
   * `loop` draws that feedback loop in its colour and dims the rest, as the map does when a loop is selected.
   * `crop` frames only the visible variables and their arrows, so a few of them fill the picture (B-133).
   * `labelSize` sets the card labels larger, wrapped to more lines; `palette` overrides colours of the theme.
   */
  opts: { hidden?: Set<string>; title?: boolean; loop?: string; crop?: boolean; labelSize?: number; palette?: Partial<Palette> } = {},
): { svg: string; width: number; height: number } {
  const hidden = opts.hidden ?? new Set<string>();
  const showTitle = opts.title ?? true;
  const C = { ...PALETTES[style.theme], ...opts.palette };
  const shadow = style.shadows ? ' filter="url(#fts-shadow)"' : '';
  const byId = new Map(model.factors.map((f) => [f.id, f]));
  const ports = assignPorts(model);
  const arcs = model.links.flatMap((l) => {
    const s = byId.get(l.source);
    const t = byId.get(l.target);
    const lp = ports.get(l.id);
    return s && t && lp ? [{ l, geo: arcGeometry(l, s, t, lp) }] : [];
  });
  const loops = engineFor(model).loops(model);
  const markers = loops.filter((loop) => loop.factorIds.every((id) => !hidden.has(id))).flatMap((loop) => loopMarker(model, loop) ?? []);
  const lit = opts.loop ? loops.find((l) => l.key === opts.loop) : undefined;
  const dim = (on: boolean) => (lit && !on ? ' opacity="0.3"' : '');
  const notes = (model.notes ?? []).map((note) => {
    const lines = wrapText(plain(note.text), Math.max(12, Math.floor((note.width - 24) / 6.6)), 12);
    return { note, lines, height: 16 + lines.length * 17 };
  });

  // The picture's edges: cards, arrow middles and ends, markers and text boxes, plus a margin.
  const crop = opts.crop && hidden.size > 0;
  const shown = (id: string) => !crop || !hidden.has(id);
  const pts: Point[] = [
    ...model.factors.filter((f) => shown(f.id)).flatMap((f) => [f.position, { x: f.position.x + CARD_W, y: f.position.y + CARD_H }]),
    ...arcs.filter(({ l }) => shown(l.source) && shown(l.target)).flatMap(({ geo }) => [geo.mid, geo.polarityPos, geo.start, geo.end]),
    ...markers.flatMap((m) => [
      { x: m.point.x - 18, y: m.point.y - 18 },
      { x: m.point.x + 18, y: m.point.y + 18 },
    ]),
    ...(crop ? [] : notes).flatMap(({ note, height }) => [note.position, { x: note.position.x + note.width, y: note.position.y + height }]),
  ];
  if (pts.length === 0) pts.push({ x: 0, y: 0 }, { x: CARD_W, y: CARD_H });
  const minX = Math.min(...pts.map((p) => p.x)) - PAD;
  const minY = Math.min(...pts.map((p) => p.y)) - PAD - TITLE_H;
  const width = Math.ceil(Math.max(...pts.map((p) => p.x)) + PAD - minX);
  const maxY = Math.max(...pts.map((p) => p.y)) + PAD;
  const height = Math.ceil(maxY + (style.copyright ? FOOT_H : 0) - minY);

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${n(minX)} ${n(minY)} ${width} ${height}" font-family="${esc(FONT)}">`,
    `<title>${esc(model.meta.title)}</title>`,
    `<desc>${esc(style.copyright ? `${model.meta.title}. ${COPYRIGHT}` : `${model.meta.title}. ${SOFTWARE}`)}</desc>`,
    '<metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    `<rdf:Description rdf:about=""><dc:title>${esc(model.meta.title)}</dc:title><dc:format>image/svg+xml</dc:format><dc:date>${date}</dc:date><dc:source>${SOURCE}</dc:source><dc:publisher>${SOFTWARE}</dc:publisher>${style.copyright ? `<dc:rights>${esc(COPYRIGHT)}</dc:rights>` : ''}</rdf:Description>`,
    '</rdf:RDF></metadata>',
    ...(style.shadows
      ? [`<defs><filter id="fts-shadow" x="-20%" y="-30%" width="140%" height="180%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="${C.shadow}"/></filter></defs>`]
      : []),
    ...(showTitle
      ? [`<text x="${n(minX + PAD)}" y="${n(minY + PAD)}" font-size="22" font-weight="600" fill="${C.ink}">${esc(model.meta.title)}</text>`]
      : []),
  );

  for (const { note, lines, height: h } of crop ? [] : notes) {
    const tint = tintHex(note.tint, style.theme);
    out.push(
      `<rect x="${note.position.x}" y="${note.position.y}" width="${note.width}" height="${h}" rx="10" fill="${tint?.fill ?? C.surface}" stroke="${tint?.line ?? C.border}"${tint ? '' : ' stroke-dasharray="4 3"'}${shadow}/>`,
      ...lines.map(
        (line, i) =>
          `<text x="${note.position.x + 12}" y="${note.position.y + 22 + i * 17}" font-size="13" fill="${C.inkSoft}">${esc(line)}</text>`,
      ),
    );
  }

  for (const f of model.factors) {
    if (hidden.has(f.id)) continue;
    const tint = tintHex(f.tint, style.theme);
    const { x, y } = f.position;
    const labelSize = opts.labelSize ?? 14;
    const lineH = labelSize * 1.2;
    const lines = labelSize === 14 ? wrapText(f.label, 21, 2) : wrapText(f.label, Math.floor((21 * 14) / labelSize), Math.floor((CARD_H - 8) / lineH));
    out.push(
      `<g data-factor="${esc(f.id)}"${dim(lit?.factorIds.includes(f.id) ?? true)}>`,
      `<rect x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" rx="14" fill="${tint?.fill ?? C.surface}" stroke="${tint?.line ?? C.border}"${shadow}/>`,
      ...lines.map(
        (line, i) =>
          `<text x="${x + CARD_W / 2}" y="${y + CARD_H / 2 + (i - (lines.length - 1) / 2) * (labelSize === 14 ? 17 : lineH)}" text-anchor="middle" dominant-baseline="central" font-size="${labelSize}" font-weight="600" fill="${C.ink}">${esc(line)}</text>`,
      ),
      '</g>',
    );
  }

  for (const { l, geo } of arcs) {
    if (hidden.has(l.source) || hidden.has(l.target)) continue;
    const deg = (geo.arrowAngleRad * 180) / Math.PI;
    const marks = l.delay === 'instant' ? 0 : l.delay === 'short' ? 2 : 3;
    const inLoop = lit?.linkIds.includes(l.id) ?? false;
    out.push(
      `<g data-link="${esc(l.id)}"${dim(inLoop)}>`,
      `<path d="${geo.pathD}" fill="none" stroke="${inLoop ? C[lit!.type] : C.inkSoft}" stroke-width="${inLoop ? 3.2 : 1.8}" stroke-linecap="round"${l.polarity === -1 ? ' stroke-dasharray="7 5"' : ''}/>`,
      l.limit
        ? `<line x1="-2" y1="-8" x2="-2" y2="8" stroke="${C.inkSoft}" stroke-width="3.2" stroke-linecap="round" transform="translate(${n(geo.end.x)} ${n(geo.end.y)}) rotate(${n(deg)})"/>`
        : `<polygon points="0,0 -11,-5.5 -11,5.5" fill="${C.inkSoft}" transform="translate(${n(geo.end.x)} ${n(geo.end.y)}) rotate(${n(deg)})"/>`,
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
      `<text text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="700" fill="${C.inkSoft}" y="0.5">${l.limit ? '⊣' : polaritySymbol(l.polarity, notation)}</text></g>`,
      '</g>',
    );
  }

  for (const m of markers) out.push(lit && m.key !== lit.key ? `<g opacity="0.3">${markerSvg(m, C)}</g>` : markerSvg(m, C));
  if (style.copyright)
    out.push(
      `<text data-copyright="" x="${n(minX + width - PAD)}" y="${n(maxY + FOOT_H - 16)}" text-anchor="end" font-size="11" fill="${C.inkFaint}">${esc(COPYRIGHT)}</text>`,
    );
  out.push('</svg>');
  return { svg: out.join('\n'), width, height };
}

export const fileName = (model: ScenarioModel, ext: string) =>
  `${model.meta.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'model'}.${ext}`;

export function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The picture as this person exports it: their own style when the edition allows it, the default otherwise. */
function render(model: ScenarioModel, canStyle: boolean) {
  const { polarityNotation, exportStyle } = usePreferences.getState();
  const style = canStyle ? exportStyle : DEFAULT_EXPORT_STYLE;
  return { ...modelToSvg(model, polarityNotation, style), style };
}

export function downloadSvg(model: ScenarioModel, canStyle = false) {
  save(new Blob([render(model, canStyle).svg], { type: 'image/svg+xml' }), fileName(model, 'svg'));
}

const CRC_TABLE = Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Writes text into a PNG as iTXt chunks (UTF-8, so any title fits), just before its end: Title, Software,
 * Copyright and so on show up in a file's info panel and in image libraries.
 */
export function withPngText(png: Uint8Array, entries: Record<string, string>): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const chunks = Object.entries(entries).map(([key, value]) => {
    const data = new Uint8Array([...enc.encode(key), 0, 0, 0, 0, 0, ...enc.encode(value)]);
    const chunk = new Uint8Array(12 + data.length);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, data.length);
    chunk.set(enc.encode('iTXt'), 4);
    chunk.set(data, 8);
    view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
    return chunk;
  });
  const iend = png.length - 12;
  const out = new Uint8Array(png.length + chunks.reduce((sum, c) => sum + c.length, 0));
  out.set(png.subarray(0, iend), 0);
  let at = iend;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  out.set(png.subarray(iend), at);
  return out;
}

/** The same picture as a PNG at twice its size, sharp on a projector or a high-resolution screen. */
export async function downloadPng(model: ScenarioModel, canStyle = false, scale = 2) {
  const { svg, width, height, style } = render(model, canStyle);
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
  if (!blob) return;
  const text: Record<string, string> = {
    Title: model.meta.title,
    Software: SOFTWARE,
    Source: SOURCE,
    'Creation Time': new Date().toISOString(),
  };
  if (style.copyright) text.Copyright = COPYRIGHT;
  const png = withPngText(new Uint8Array(await blob.arrayBuffer()), text);
  save(new Blob([png], { type: 'image/png' }), fileName(model, 'png'));
}
