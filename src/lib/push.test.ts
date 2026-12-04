import { describe, expect, it, vi } from 'vitest';

// These tests run without a browser; the stores only need the address and an event hook.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, localStorage: storage });
const { useStudio } = await import('../store/useStudio');
const { useRun } = await import('../store/useRun');
const { encodeModel } = await import('./share');
const { engineFor } = await import('../engine/engine');
const { isFlatRun, STEP_POINTS } = await import('../engine/flat');
const { closeFlatHint, flatHintClosed, pushSize, pushTarget } = await import('./push');

/** What a newcomer draws: two new variables and one reinforcing loop, every value at rest. */
function drawLoop() {
  const st = useStudio.getState();
  st.newModel();
  const a = st.addFactor({ x: 0, y: 0 }, 'Users');
  const b = st.addFactor({ x: 200, y: 0 }, 'Word of mouth');
  st.addLink(a, b);
  st.addLink(b, a);
  return useStudio.getState().model;
}

const simulate = () => {
  const model = useStudio.getState().model;
  const engine = engineFor(model);
  const loops = engine.loops(model);
  return { model, loops, result: engine.run(model, { nudges: useRun.getState().nudges, loops }) };
};

describe('Give it a push (B-092)', () => {
  it('sets a resting two-variable reinforcing loop moving with one push', () => {
    drawLoop();
    useRun.getState().reset();
    const before = simulate();
    expect(before.loops.map((l) => l.type)).toEqual(['R']);
    expect(isFlatRun(before.model, before.result)).toBe(true);

    const target = pushTarget(before.model, before.loops)!;
    expect(before.loops[0].factorIds).toContain(target.id);
    useRun.getState().push(target.id, pushSize(target), before.model.meta.horizon);

    const run = useRun.getState();
    expect(run.nudges).toEqual([{ time: 0, factorId: target.id, delta: STEP_POINTS }]);
    expect(run.playing).toBe(true);
    expect(run.open).toBe(true);
    const after = simulate();
    expect(isFlatRun(after.model, after.result)).toBe(false);
    // Both variables of the loop move, not only the one pushed.
    for (const f of after.model.factors) expect(after.result.values[f.id].at(-1)).toBeGreaterThan(55);
  });

  it('leaves the model, its share code and the undo history as they were, and Start over clears it', async () => {
    drawLoop();
    useRun.getState().reset();
    const before = useStudio.getState();
    const json = JSON.stringify(before.model);
    const code = await encodeModel(before.model);
    const { past, future } = before;

    const target = pushTarget(before.model, engineFor(before.model).loops(before.model))!;
    useRun.getState().push(target.id, -pushSize(target), before.model.meta.horizon);
    expect(useRun.getState().nudges).toHaveLength(1);

    const after = useStudio.getState();
    expect(after.model).toBe(before.model);
    expect(JSON.stringify(after.model)).toBe(json);
    expect(await encodeModel(after.model)).toBe(code);
    expect(after.past).toBe(past);
    expect(after.future).toBe(future);

    useRun.getState().reset();
    expect(useRun.getState().nudges).toEqual([]);
  });

  it('pushes from the start when the run has already ended', () => {
    const model = drawLoop();
    const f = model.factors[0];
    useRun.getState().reset();
    useRun.getState().setTime(model.meta.horizon);
    useRun.getState().push(f.id, pushSize(f), model.meta.horizon);
    expect(useRun.getState().nudges).toEqual([{ time: 0, factorId: f.id, delta: STEP_POINTS }]);
  });
});

describe('the flat-run hint (B-104)', () => {
  it('stays closed for the model it was closed on, and only that one', () => {
    expect(flatHintClosed('model-a')).toBe(false);
    closeFlatHint('model-a');
    closeFlatHint('model-a');
    expect(flatHintClosed('model-a')).toBe(true);
    expect(flatHintClosed('model-b')).toBe(false);
    expect(JSON.parse(memory.get('fts-flat-hint-closed')!)).toEqual(['model-a']);
  });
});
