import { describe, expect, it } from 'vitest';
import { svgForPdf, winAnsi } from './pdfText';

describe('PDF text', () => {
  it('keeps Windows-1252 text and gives other characters a stand-in', () => {
    expect(winAnsi('Étape 1 sur 6 · d’équilibrage © “x” €5 …')).toBe('Étape 1 sur 6 · d’équilibrage © “x” €5 …');
    expect(winAnsi('a − b → c ⊣ 😀')).toBe('a – b -> c | ?');
  });

  it('draws the limit mark as lines, centres text without dominant-baseline and uses a built-in font', () => {
    const out = svgForPdf(
      '<svg font-family="Inter, sans-serif"><text text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="700" fill="#524C42" y="0.5">⊣</text>' +
        '<text x="10" y="20" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="600" fill="#000">−</text></svg>',
    );
    expect(out).not.toContain('⊣');
    expect(out).toContain('<path d="M -4 0 H 3 M 3 -4.5 V 4.5" fill="none" stroke="#524C42"');
    expect(out).toContain('font-family="helvetica"');
    expect(out).not.toContain('dominant-baseline');
    expect(out).toContain('y="23.5"');
    expect(out).toContain('font-weight="bold"');
    expect(out).toContain('>–</text>');
  });
});
