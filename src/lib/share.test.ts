import { describe, expect, it } from 'vitest';
import { bindFormula } from '../engine/formula';
import { normalizeModel } from '../engine/model';
import { runStockFlow } from '../engine/stockflow';
import type { ScenarioModel } from '../engine/types';
import { LOCALES } from '../i18n/locale';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { AGENCY, starterById } from '../templates/byId';
import { localizeStarter } from '../templates/translations';
import v080 from './fixtures/share-v0.8.0.json?raw';
import starterCodes from './fixtures/starter-codes.json?raw';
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

describe('Share codes and random draws', () => {
  it('leave every starter’s code as it was before random draws existed', async () => {
    const before = JSON.parse(starterCodes) as Record<string, string>;
    const now: Record<string, string> = {};
    for (const base of BUILTIN_TEMPLATES) {
      for (const locale of LOCALES) {
        const code = await encodeModel(normalizeModel(localizeStarter(base, locale))!);
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)));
        now[`${base.meta.id}/${locale}`] = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
      }
    }
    expect(now).toEqual(before);
  });

  it('carry the seed, so the link replays the identical run', async () => {
    const base = normalizeModel(localizeStarter(starterById(AGENCY), 'en'))!;
    const target = base.factors.find((f) => f.role === 'dynamic' && f.kind !== 'stock')!;
    const model: ScenarioModel = {
      ...base,
      meta: { ...base.meta, seed: 987654321 },
      factors: base.factors.map((f) => (f.id === target.id ? { ...f, unit: 'x', formula: 'normal(50, 10)' } : f)),
    };
    const opened = (await decodeModel(await encodeModel(model)))!;
    expect(opened.meta.seed).toBe(987654321);
    expect(runStockFlow(opened).values).toEqual(runStockFlow(model).values);
    expect(runStockFlow({ ...opened, meta: { ...opened.meta, seed: 1 } }).values).not.toEqual(runStockFlow(model).values);
  });
});

describe('Limit arrows (B-065)', () => {
  const limited = (): ScenarioModel => {
    const base = normalizeModel(localizeStarter(starterById(AGENCY), 'en'))!;
    return { ...base, links: base.links.map((l, i) => (i === 0 ? { ...l, limit: true } : l)) };
  };

  it('survive a share code', async () => {
    const model = limited();
    const back = (await decodeModel(await encodeModel(model)))!;
    expect(back.links[0].limit).toBe(true);
    expect(back).toEqual(model);
  });

  it('survive a model file, and only a real true counts', () => {
    const model = limited();
    expect(normalizeModel(JSON.parse(JSON.stringify(model, null, 2)))).toEqual(model);
    const odd = { ...model, links: model.links.map((l, i) => (i === 0 ? { ...l, limit: 'yes' } : i === 1 ? { ...l, limit: false } : l)) };
    const read = normalizeModel(JSON.parse(JSON.stringify(odd)))!;
    expect('limit' in read.links[0]).toBe(false);
    expect('limit' in read.links[1]).toBe(false);
  });

  it('leave a model without them as it was, so no starter code changes', () => {
    for (const base of BUILTIN_TEMPLATES) for (const l of normalizeModel(base)!.links) expect('limit' in l, base.meta.id).toBe(false);
  });
});

describe('Lookup tables (B-044)', () => {
  it('survive a share code, points and all, and run the same', async () => {
    const base = normalizeModel(localizeStarter(starterById(AGENCY), 'en'))!;
    const target = base.factors.find((f) => f.role === 'dynamic' && f.kind !== 'stock')!;
    const formula = 'lookup(time; 0,10; 6,40; 12.5,85; 24,90)';
    const model: ScenarioModel = { ...base, factors: base.factors.map((f) => (f.id === target.id ? { ...f, formula } : f)) };
    expect(bindFormula(model, target.id)).toMatchObject({ builtins: ['lookup', 'time'] });
    const back = (await decodeModel(await encodeModel(model)))!;
    expect(back.factors.find((f) => f.id === target.id)!.formula).toBe(formula);
    expect(back).toEqual(model);
    const run = runStockFlow(back);
    expect(run.values).toEqual(runStockFlow(model).values);
    // Halfway between month 0 and 6 the table gives 25.
    expect(run.values[target.id][Math.round(3 / back.meta.dt)]).toBeCloseTo(25, 6);
  });
});
