import frauncesUrl from '../assets/fonts/Fraunces72pt-BlackItalic.ttf?url';
import interBoldUrl from '../assets/fonts/Inter-Bold.ttf?url';
import interUrl from '../assets/fonts/Inter-Regular.ttf?url';

/**
 * The carousel's fonts (B-133), open stand-ins for Steff's commercial house fonts: Fraunces Black Italic for
 * headlines (for Grenadine MVB Black), Inter for everything else (for Aptos). Both are under the SIL Open Font
 * License; the licences sit beside the files in src/assets/fonts. Only the carousel imports this module, and it
 * is loaded when someone asks for a carousel, so the fonts never weigh on the studio itself.
 */

export interface CarouselFont {
  file: string;
  family: string;
  style: string;
  /** Cap height as a share of the font size, from the font's OS/2 table. */
  cap: number;
  url: string;
}

export const DISPLAY = 'Fraunces';
export const TEXT = 'Inter';

export const CAROUSEL_FONTS: CarouselFont[] = [
  { file: 'Fraunces72pt-BlackItalic.ttf', family: DISPLAY, style: 'normal', cap: 0.7, url: frauncesUrl },
  { file: 'Inter-Regular.ttf', family: TEXT, style: 'normal', cap: 0.7275, url: interUrl },
  { file: 'Inter-Bold.ttf', family: TEXT, style: 'bold', cap: 0.7275, url: interBoldUrl },
];

/** Each font's bytes as the binary string jsPDF's file system takes. */
export async function loadCarouselFonts(): Promise<{ font: CarouselFont; data: string }[]> {
  return Promise.all(
    CAROUSEL_FONTS.map(async (font) => {
      const bytes = new Uint8Array(await (await fetch(font.url)).arrayBuffer());
      let data = '';
      for (let i = 0; i < bytes.length; i += 0x8000) data += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return { font, data };
    }),
  );
}
