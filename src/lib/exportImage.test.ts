import { describe, expect, it } from 'vitest';
import { loopMarker } from '../canvas/geometry';
import { engineFor } from '../engine/engine';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { modelToSvg, wrapText } from './exportImage';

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
    const m = structuredClone(BUILTIN_TEMPLATES[0]);
    m.meta.title = 'Cash & <growth>';
    m.factors[0].label = 'R&D "budget"';
    const { svg } = modelToSvg(m);
    expect(svg).toContain('Cash &amp; &lt;growth&gt;');
    expect(svg).toContain('R&amp;D &quot;budget&quot;');
  });

  it('wraps a long label onto two lines and cuts what does not fit', () => {
    expect(wrapText('Werkdruk van het team', 21, 2)).toEqual(['Werkdruk van het team']);
    expect(wrapText('Mond-tot-mondreclame bij tevreden klanten', 21, 2)).toEqual(['Mond-tot-mondreclame', 'bij tevreden klanten']);
    const cut = wrapText('een heel lange naam die echt niet op twee regels past', 21, 2);
    expect(cut).toHaveLength(2);
    expect(cut[1].endsWith('…')).toBe(true);
  });
});
