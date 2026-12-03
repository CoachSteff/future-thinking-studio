/** Text for the presentation PDF (exportPdf.ts), kept apart so it can be tested without the PDF library. */

export const FONT = 'helvetica';

// The PDF's built-in fonts know the Windows-1252 characters only; a few common others get a stand-in.
const CP1252_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const STAND_IN: Record<string, string> = { '−': '–', '→': '->', '←': '<-', '↔': '<->', '≥': '>=', '≤': '<=', '≈': '~', '≠': '!=', '⊣': '|' };
export function winAnsi(text: string): string {
  return Array.from(text.normalize('NFC'), (ch) => {
    const c = ch.codePointAt(0) ?? 0;
    if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || c === 0x0a || CP1252_EXTRA.includes(ch)) return ch;
    return STAND_IN[ch] ?? '?';
  }).join('');
}

/** The image export's SVG, made ready for the PDF: its font, bold weights, and the limit mark drawn as lines. */
export function svgForPdf(svg: string): string {
  return winAnsi(
    svg
      .replace(/<text([^>]*?)fill="([^"]+)"([^>]*)>⊣<\/text>/g, (_m, _a, color: string) =>
        `<path d="M -4 0 H 3 M 3 -4.5 V 4.5" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>`,
      )
      // svg2pdf ignores dominant-baseline, so centred text moves down by about a third of its size instead.
      .replace(/<text([^>]*?) dominant-baseline="central"([^>]*)>/g, (_m, a: string, b: string) => {
        const attrs = a + b;
        const size = Number(/font-size="([\d.]+)"/.exec(attrs)?.[1] ?? 12);
        const y = Number(/ y="(-?[\d.]+)"/.exec(attrs)?.[1] ?? 0);
        const shifted = ` y="${Math.round((y + size * 0.35) * 10) / 10}"`;
        return `<text${/ y="/.test(attrs) ? attrs.replace(/ y="-?[\d.]+"/, shifted) : attrs + shifted}>`;
      })
      .replace(/font-family="[^"]*"/, `font-family="${FONT}"`)
      .replace(/font-weight="(600|700)"/g, 'font-weight="bold"'),
  );
}
