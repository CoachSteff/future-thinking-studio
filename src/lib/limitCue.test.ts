import { describe, expect, it, vi } from 'vitest';

// These tests run without a browser; the stores only need the address and an event hook.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, localStorage: storage });
const { useStudio } = await import('../store/useStudio');
const { usePreferences } = await import('./preferences');
const { BUILTIN_TEMPLATES } = await import('../templates/starters');
const { localizeStarter } = await import('../templates/translations');
const { engineFor } = await import('../engine/engine');
const { limitCue, limitsOf } = await import('../engine/limits');
const { pushSize, pushTarget } = await import('./push');
const { modelFileText } = await import('./share');
type Factor = ReturnType<typeof useStudio.getState>['model']['factors'][number];

const F = (extra: Partial<Factor> = {}): Factor => ({
  id: 'f', label: 'f', role: 'dynamic', tint: 'none', initial: 50, inertia: 2, position: { x: 0, y: 0 }, pinnedToChart: true, ...extra,
});

describe('limitCue (B-112)', () => {
  const custom = F({ unit: '%', min: 10, max: 80 });
  it('is null inside the range', () => expect(limitCue(custom, 45)).toBeNull());
  it('is null exactly at the minimum', () => expect(limitCue(custom, 10)).toBeNull());
  it('is null exactly at the maximum', () => expect(limitCue(custom, 80)).toBeNull());
  it('names the maximum above a custom maximum', () => expect(limitCue(custom, 124)).toEqual({ side: 'above', limit: 80 }));
  it('names the minimum below a custom minimum', () => expect(limitCue(custom, 3)).toEqual({ side: 'below', limit: 10 }));

  it('uses the default limits: 0 to 100 for an index, no maximum for a unit, none with null', () => {
    expect(limitCue(F(), 100)).toBeNull();
    expect(limitCue(F(), 155)).toEqual({ side: 'above', limit: 100 });
    expect(limitCue(F(), -2)).toEqual({ side: 'below', limit: 0 });
    expect(limitCue(F({ unit: 'clients' }), 1e6)).toBeNull();
    expect(limitCue(F({ min: null, max: null }), -1e6)).toBeNull();
    // A rounding hair past a limit is at the limit.
    expect(limitCue(custom, 80 + 1e-12)).toBeNull();
  });
});

describe('No limits (B-112)', () => {
  it('a run without No limits keeps every variable of every starter within its limits, even after a hard push', () => {
    for (const starter of BUILTIN_TEMPLATES) {
      const model = localizeStarter(starter, 'en');
      const engine = engineFor(model);
      const loops = engine.loops(model);
      const target = pushTarget(model, loops) ?? model.factors[0];
      for (const delta of [5 * pushSize(target), -5 * pushSize(target)]) {
        const result = engine.run(model, { loops, nudges: [{ time: 0, factorId: target.id, delta }] });
        for (const f of model.factors) {
          if (f.data) continue;
          const { lo, hi } = limitsOf(f);
          for (const v of result.values[f.id]) {
            expect(v, `${starter.meta.id} ${f.id}`).toBeGreaterThanOrEqual(lo);
            expect(v, `${starter.meta.id} ${f.id}`).toBeLessThanOrEqual(hi);
          }
        }
      }
    }
  });

  it('with No limits Market saturation runs past its 100 % maximum, and the cue says so', () => {
    const model = localizeStarter(BUILTIN_TEMPLATES.find((m) => m.meta.id === 'first-model')!, 'en');
    const engine = engineFor(model);
    const loops = engine.loops(model);
    const target = pushTarget(model, loops)!;
    const nudges = [{ time: 0, factorId: target.id, delta: pushSize(target) }];
    const saturation = model.factors.find((f) => f.id === 'saturation')!;
    const free = engine.run(model, { loops, nudges, noLimits: true }).values.saturation;
    expect(Math.max(...free)).toBeGreaterThan(100);
    expect(limitCue(saturation, Math.max(...free))).toEqual({ side: 'above', limit: 100 });
    const held = engine.run(model, { loops, nudges }).values.saturation;
    expect(Math.max(...held)).toBeLessThanOrEqual(100);
    expect(held.every((v) => limitCue(saturation, v) === null)).toBe(true);
  });

  it('turning No limits on and off leaves the saved model as it was', () => {
    const st = useStudio.getState();
    st.loadModel(localizeStarter(BUILTIN_TEMPLATES.find((m) => m.meta.id === 'first-model')!, 'en'));
    const before = modelFileText(useStudio.getState().model);
    const model = useStudio.getState().model;
    usePreferences.getState().setNoLimits(true);
    engineFor(model).run(model, { noLimits: usePreferences.getState().noLimits });
    expect(modelFileText(useStudio.getState().model)).toBe(before);
    usePreferences.getState().setNoLimits(false);
    expect(modelFileText(useStudio.getState().model)).toBe(before);
  });
});
