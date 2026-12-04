import { describe, expect, it, vi } from 'vitest';

// These tests run without a browser; the stores only need the address and an event hook.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, localStorage: storage });
const { useStudio } = await import('../store/useStudio');
const { BUILTIN_TEMPLATES } = await import('./starters');
const { localizeStarter } = await import('./translations');
const { engineFor } = await import('../engine/engine');
const { isFlatRun } = await import('../engine/flat');
const { earlyLimitHit } = await import('../engine/pace');
const { pushSize, pushTarget } = await import('../lib/push');
const { behaviourKey } = await import('../lib/modelKeys');
type Model = ReturnType<typeof useStudio.getState>['model'];

/**
 * The walkthrough of "Your first model" (B-093), stage by stage, built the way its steps tell a newcomer to build
 * it: in the studio's store, with the same calls the canvas and the inspector make.
 */
const starter = BUILTIN_TEMPLATES.find((m) => m.meta.id === 'first-model')!;

/** Simulate, then push once under the chart, as the flat run offers (B-092). */
function pushed(model: Model) {
  const engine = engineFor(model);
  const loops = engine.loops(model);
  const resting = engine.run(model, { loops });
  const target = pushTarget(model, loops)!;
  const result = engine.run(model, { loops, nudges: [{ time: 0, factorId: target.id, delta: pushSize(target) }] });
  return { loops, resting, target, result };
}

/** Stage 1: two variables and a reinforcing loop between them, drawn on a blank canvas at the starter's pace. */
function stageOne(): Model {
  const st = useStudio.getState();
  st.newModel();
  st.patchModel({ meta: { ...useStudio.getState().model.meta, horizon: starter.meta.horizon, paceHorizon: starter.meta.paceHorizon } });
  const a = st.addFactor({ x: 0, y: 0 }, 'Customers');
  const b = st.addFactor({ x: 300, y: 0 }, 'Word of mouth');
  st.addLink(a, b);
  st.addLink(b, a);
  return useStudio.getState().model;
}

/** Stage 2: the starter, plus the arrow from Market saturation to Customers, set to Limits in the inspector. */
function stageTwo(): Model {
  const st = useStudio.getState();
  st.loadModel(localizeStarter(starter, 'en'));
  st.addLink('saturation', 'customers');
  const sel = useStudio.getState().selection;
  expect(sel?.kind).toBe('link');
  st.updateLink(sel!.id, { limit: true });
  return useStudio.getState().model;
}

const quarterChange = (v: number[]) => Math.abs(v.at(-1)! - v[Math.round(0.75 * (v.length - 1))]);

describe('Your first model (B-093)', () => {
  it('stage 1: a pushed two-variable reinforcing loop climbs over most of the chart without an early limit hit', () => {
    const model = stageOne();
    const { loops, resting, target, result } = pushed(model);
    expect(loops.map((l) => l.type)).toEqual(['R']);
    expect(isFlatRun(model, resting)).toBe(true);
    const v = result.values[target.id];
    for (let i = 1; i < v.length; i++) expect(v[i]).toBeGreaterThanOrEqual(v[i - 1] - 1e-9);
    expect(earlyLimitHit(model, result)).toBeNull();
    // Still visibly climbing past the middle of the chart, and faster at the end than at the start.
    const mid = Math.round(0.5 * (v.length - 1));
    expect(v[mid] - v[mid - 10]).toBeGreaterThan(v[10] - v[0]);
    expect(v[mid]).toBeLessThan(100);
  });

  it('stage 1 runs the same in the starter, where Market saturation is not yet in a loop', () => {
    const one = stageOne();
    const drawn = pushed(one).result.values[one.factors[0].id];
    const model = normalized(starter);
    const { loops, resting, target, result } = pushed(model);
    expect(loops.map((l) => l.type)).toEqual(['R']);
    expect(target.id).toBe('customers');
    expect(isFlatRun(model, resting)).toBe(true);
    expect(earlyLimitHit(model, result)).toBeNull();
    expect(result.values.customers.at(-1)).toBeCloseTo(drawn.at(-1)!, 6);
    expect(result.values.customers[120]).toBeCloseTo(drawn[120], 6);
  });

  it('stage 2: a limit arrow from Market saturation adds a balancing loop and the curve levels off', () => {
    const model = stageTwo();
    const { loops, resting, target, result } = pushed(model);
    expect(loops.map((l) => l.type).sort()).toEqual(['B', 'R']);
    // Setting an arrow to Limits restarts the run, as any change to its effect does.
    const pushing = { ...model, links: model.links.map((l) => ({ ...l, limit: undefined })) };
    expect(behaviourKey(pushing)).not.toBe(behaviourKey(model));
    expect(target.id).toBe('customers');
    expect(isFlatRun(model, resting)).toBe(true);
    const v = result.values.customers;
    for (let i = 1; i < v.length; i++) expect(v[i]).toBeGreaterThanOrEqual(v[i - 1] - 1e-9);
    // It levels off below the market's edge: the last quarter of the run moves less than 5 % of the 0-100 range.
    expect(quarterChange(v)).toBeLessThan(5);
    expect(v.at(-1)!).toBeGreaterThan(v[0] + 8);
    expect(v.at(-1)!).toBeLessThan(72);
    // Growth slows: the last quarter adds less than the first, where stage 1 added more and more.
    expect(quarterChange(v)).toBeLessThan(v[Math.round(0.25 * (v.length - 1))] - v[0]);
  });
});

function normalized(m: Model): Model {
  useStudio.getState().loadModel(localizeStarter(m, 'en'));
  return useStudio.getState().model;
}
