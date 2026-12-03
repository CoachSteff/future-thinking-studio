import { describe, expect, it, vi } from 'vitest';
import { BUILTIN_TEMPLATES } from '../templates/starters';

// These tests run without a browser; the stores only need the address and an event hook.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, localStorage: storage });
const { useStudio } = await import('./useStudio');
const { useRun } = await import('./useRun');
const { encodeModel } = await import('../lib/share');
const { runAction } = await import('../lib/actions');

describe('The disturbance test', () => {
  it('restarts the run with one step and plays it, without touching the model, its share code or the undo history', async () => {
    const template = BUILTIN_TEMPLATES[0];
    useStudio.getState().loadModel(template, 'm-disturb');
    const f = useStudio.getState().model.factors[0];
    useStudio.getState().updateFactor(f.id, { label: `${f.label} edited` });
    const before = useStudio.getState();
    const json = JSON.stringify(before.model);
    const code = await encodeModel(before.model);
    const { past, future } = before;

    useRun.getState().nudge(f.id, 5);
    useRun.getState().setTime(7);
    useRun.getState().disturb(f.id, 10, 1);

    const run = useRun.getState();
    expect(run.nudges).toEqual([{ time: 1, factorId: f.id, delta: 10 }]);
    expect(run.time).toBe(0);
    expect(run.playing).toBe(true);
    expect(run.open).toBe(true);

    const after = useStudio.getState();
    expect(after.model).toBe(before.model);
    expect(JSON.stringify(after.model)).toBe(json);
    expect(await encodeModel(after.model)).toBe(code);
    expect(after.past).toBe(past);
    expect(after.future).toBe(future);

    // Start over clears the step again.
    useRun.getState().reset();
    expect(useRun.getState().nudges).toEqual([]);
  });

  it('is open to the assistant through control_simulation, at time 1 by default', async () => {
    const f = useStudio.getState().model.factors[1];
    const past = useStudio.getState().past;
    await runAction('control_simulation', { disturbance: { variable: f.label, change: 10 } });
    expect(useRun.getState().nudges).toEqual([{ time: 1, factorId: f.id, delta: 10 }]);
    expect(useStudio.getState().past).toBe(past);
    useRun.getState().reset();
  });
});
