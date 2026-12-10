import { describe, expect, it } from 'vitest';
import { loopMarker } from '../canvas/geometry';
import { engineFor } from '../engine/engine';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { AGENCY, starterById } from '../templates/byId';
import { COPYRIGHT, modelToSvg, withPngText, wrapText } from './exportImage';

describe('exporting the diagram as an image', () => {
  it('draws every variable, arrow, polarity and loop marker of each starter', () => {
    for (const m of BUILTIN_TEMPLATES) {
      const { svg, width, height } = modelToSvg(m);
      expect(width).toBeGreaterThan(200);
      expect(height).toBeGreaterThan(200);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
      for (const f of m.factors) expect(svg, `${m.meta.id}: ${f.id}`).toContain(`data-factor="${f.id}"`);
      for (const l of m.links) expect(svg, `${m.meta.id}: ${l.id}`).toContain(`data-link="${l.id}"`);
      const polarities = svg.match(/>[+−]<\/text>/g) ?? [];
      expect(polarities).toHaveLength(m.links.length);
      const markers = engineFor(m).loops(m).flatMap((loop) => loopMarker(m, loop) ?? []);
      for (const mk of markers) expect(svg).toContain(`>${mk.code}</text>`);
      expect((svg.match(/<g[ >]/g) ?? []).length).toBe((svg.match(/<\/g>/g) ?? []).length);
    }
  });

  it('keeps labels and titles safe for XML', () => {
    const m = structuredClone(starterById(AGENCY));
    m.meta.title = 'Cash & <growth>';
    m.factors[0].label = 'R&D "budget"';
    const { svg } = modelToSvg(m);
    expect(svg).toContain('Cash &amp; &lt;growth&gt;');
    expect(svg).toContain('R&amp;D &quot;budget&quot;');
  });

  it('has a transparent background and carries the copyright line and metadata by default', () => {
    const m = starterById(AGENCY);
    const { svg } = modelToSvg(m, 'sd', undefined, '2026-11-29');
    expect(svg).not.toContain('#FBF9F6');
    expect(svg).toContain('data-copyright=""');
    expect(svg).toContain(`<dc:rights>Future Thinking Studio © CoachSteff.live</dc:rights>`);
    expect(svg).toContain('<dc:date>2026-11-29</dc:date>');
    expect(svg).not.toContain('fts-shadow');
  });

  it('follows the export style: dark colours, shadows, no copyright line', () => {
    const m = starterById(AGENCY);
    const { svg } = modelToSvg(m, 'senge', { theme: 'dark', shadows: true, copyright: false });
    expect(svg).toContain('fill="#FBF9F6"');
    expect(svg).toContain('<filter id="fts-shadow"');
    expect(svg).toContain('filter="url(#fts-shadow)"');
    expect(svg).not.toContain(COPYRIGHT);
    expect(svg.match(/>[so]<\/text>/g)).toHaveLength(m.links.length);
  });

  it('writes text into a PNG before its end chunk, with a valid checksum', () => {
    // A 1x1 PNG: signature, IHDR, IDAT, IEND.
    const png = Uint8Array.from(
      atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='),
      (c) => c.charCodeAt(0),
    );
    const out = withPngText(png, { Copyright: COPYRIGHT });
    const text = new TextDecoder().decode(out);
    expect(text).toContain('iTXtCopyright');
    expect(text).toContain(COPYRIGHT);
    expect(text.indexOf('iTXt')).toBeLessThan(text.indexOf('IEND'));
    expect(out.length).toBe(png.length + 12 + 'Copyright'.length + 5 + new TextEncoder().encode(COPYRIGHT).length);
    // The checksum covers the chunk type and data.
    const len = new DataView(out.buffer).getUint32(png.length - 12);
    const start = png.length - 12;
    const crc = new DataView(out.buffer).getUint32(start + 8 + len);
    let c = 0xffffffff;
    for (const b of out.subarray(start + 4, start + 8 + len)) {
      c ^= b;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    expect(crc).toBe((c ^ 0xffffffff) >>> 0);
  });

  it('wraps a long label onto two lines and cuts what does not fit', () => {
    expect(wrapText('Werkdruk van het team', 21, 2)).toEqual(['Werkdruk van het team']);
    expect(wrapText('Mond-tot-mondreclame bij tevreden klanten', 21, 2)).toEqual(['Mond-tot-mondreclame', 'bij tevreden klanten']);
    const cut = wrapText('een heel lange naam die echt niet op twee regels past', 21, 2);
    expect(cut).toHaveLength(2);
    expect(cut[1].endsWith('…')).toBe(true);
  });
});
