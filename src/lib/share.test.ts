import { describe, expect, it } from 'vitest';
import { normalizeModel } from '../engine/model';
import type { ScenarioModel } from '../engine/types';
import { LOCALES } from '../i18n/locale';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { localizeStarter } from '../templates/translations';
import v080 from './fixtures/share-v0.8.0.json?raw';
import { decodeModel, encodeModel } from './share';

// Made by the share code at git tag v0.8.0: a French starter with every optional field a user can add on top.
const old = JSON.parse(v080) as { code: string; model: ScenarioModel };

const deflate = async (text: string) => {
  const stream = new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

describe('Share codes', () => {
  it('still opens a link made by v0.8.0 to the same model', async () => {
    expect(await decodeModel(old.code)).toEqual(old.model);
  });

  it('round-trips every starter in every language unchanged', async () => {
    for (const base of BUILTIN_TEMPLATES) {
      for (const locale of LOCALES) {
        const model = normalizeModel(localizeStarter(base, locale))!;
        expect(await decodeModel(await encodeModel(model)), `${base.meta.id} (${locale})`).toEqual(model);
      }
    }
  });

  it('round-trips every optional field', async () => {
    const model = { ...old.model, factors: old.model.factors.map((f) => ({ ...f, position: { x: Math.round(f.position.x), y: Math.round(f.position.y) } })) };
    expect(await decodeModel(await encodeModel(model))).toEqual(model);
  });

  it('rounds map positions to whole pixels and bends to hundredths', async () => {
    const model = { ...old.model, links: old.model.links.map((l, i) => (i === 0 ? { ...l, curvature: 0.12345, skew: 0.2049 } : l)) };
    const back = (await decodeModel(await encodeModel(model)))!;
    expect(old.model.factors[0].position).toEqual({ x: 81.37, y: 79.6 });
    expect(back.factors[0].position).toEqual({ x: 81, y: 80 });
    expect(back.links[0]).toMatchObject({ curvature: 0.12, skew: 0.2 });
  });

  it('is shorter than the v0.8.0 code for the same model', async () => {
    expect((await encodeModel(old.model)).length).toBeLessThan(old.code.length - 300);
  });

  it('never throws on a malformed packed code', async () => {
    for (const junk of [[1, null, [5, 'x', null], [null, [0, 'a']], 'x', 3, [7], [[]], 9], [1], [2, {}], [1, {}, 'factors', {}]]) {
      const m = await decodeModel(await deflate(JSON.stringify(junk)));
      if (m) expect(normalizeModel(m)).toEqual(m);
    }
    expect(await decodeModel(await deflate(JSON.stringify([2, {}])))).toBeNull();
  });
});
