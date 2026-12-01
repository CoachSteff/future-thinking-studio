import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { normalizeModel } from '../engine/model';
import { LOCALES } from '../i18n/locale';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { localizeStarter } from '../templates/translations';
import { qrMatrix } from './qr';
import { encodeModel, shareUrl } from './share';

// Where the studio is hosted; shareUrl builds the link from the page's address.
const HOSTED = new URL('https://coachsteff.github.io/future-thinking-studio/');
// The level QrDialog uses for a full model link.
const LEVEL = 'L';
// Room left in every link, so that a small edit to a starter still fits.
const MARGIN = 100;

const fits = (text: string) => qrMatrix(text, LEVEL) !== null;

/**
 * How many characters the link could still grow and fit, found by asking the QR library itself.
 * Negative when it does not fit: how many characters it would have to lose.
 */
function margin(url: string): number {
  const ok = (n: number) => fits(n >= 0 ? url + 'x'.repeat(n) : url.slice(0, n));
  // Bracket the edge so that ok(lo) holds and ok(hi) does not, then halve the gap.
  let lo = 0;
  let hi = 0;
  if (ok(0)) for (hi = 1; ok(hi); hi *= 2) lo = hi;
  else for (lo = -1; !ok(lo); lo *= 2) hi = lo;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (ok(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

describe('Starter share links in a QR code', () => {
  beforeAll(() => vi.stubGlobal('location', HOSTED));
  afterAll(() => vi.unstubAllGlobals());

  it('fits the full share link of every starter, in every language', async () => {
    const rows: { starter: string; locale: string; length: number; margin: number }[] = [];
    const misfits: string[] = [];
    for (const base of BUILTIN_TEMPLATES) {
      for (const locale of LOCALES) {
        // The model as the studio holds it after opening the starter in this language.
        const model = normalizeModel(localizeStarter(base, locale))!;
        const url = shareUrl(await encodeModel(model));
        if (!fits(url)) misfits.push(`${base.meta.id} (${locale}, ${url.length} characters)`);
        rows.push({ starter: base.meta.id, locale, length: url.length, margin: margin(url) });
      }
    }
    console.table(rows);
    expect(rows).toHaveLength(BUILTIN_TEMPLATES.length * LOCALES.length);
    expect(misfits, 'share links too long for a QR code').toEqual([]);
    expect(rows.filter((r) => r.margin < MARGIN), `share links with less than ${MARGIN} characters to spare`).toEqual([]);
  }, 60_000);
});
