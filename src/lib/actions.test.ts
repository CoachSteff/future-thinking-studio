import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILTIN_TEMPLATES } from '../templates/starters';

// These tests run without a browser; the stores only need the address and an event hook.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, localStorage: storage });
const { useStudio } = await import('../store/useStudio');
const { useRun } = await import('../store/useRun');
const { usePreferences } = await import('./preferences');
const { useLibrary } = await import('../store/useLibrary');
const { STUDIO_ACTIONS, runAction, studioActions, actionDeclarations } = await import('./actions');

const st = useStudio.getState;
const names = new Set(studioActions().map((a) => a.name));

/**
 * Every way a person changes the studio, by store method, and the assistant action that does the same. A
 * store method that only serves the interface itself (a drag in progress, the address bar) is listed as such.
 * A new method fails this test until it is given an action or a reason.
 */
const COVERAGE: Record<string, Record<string, string>> = {
  studio: {
    setPresenting: 'present',
    setStep: 'go_to',
    setScreen: 'go_to',
    syncAddress: 'internal: reads the address bar',
    loadModel: 'open_starter',
    newModel: 'new_model',
    select: 'select',
    selectGroup: 'select',
    placeCards: 'arrange_variables',
    nudgeGroup: 'arrange_variables',
    deleteGroup: 'delete_variable',
    pushHistory: 'internal: a drag records its own undo step',
    moveFactor: 'arrange_variables',
    setLinkShape: 'internal: the live shape while a handle is dragged',
    addFactor: 'add_variable',
    updateFactor: 'update_variable',
    deleteFactor: 'delete_variable',
    addLink: 'add_link',
    redockLink: 'update_link',
    updateLink: 'update_link',
    deleteLink: 'delete_link',
    addNote: 'add_comment',
    updateNote: 'update_comment',
    placeNote: 'update_comment',
    deleteNote: 'delete_comment',
    pasteCards: 'add_variable',
    addForce: 'add_force',
    updateForce: 'update_force',
    deleteForce: 'delete_force',
    placeForce: 'place_force',
    patchModel: 'set_scenario_matrix',
    setLoopLabel: 'name_loop',
    undo: 'undo',
    redo: 'redo',
  },
  run: {
    setTime: 'control_simulation',
    setPlaying: 'control_simulation',
    setSpeed: 'control_simulation',
    nudge: 'control_simulation',
    disturb: 'control_simulation',
    push: 'control_simulation',
    predict: 'predict',
    setOpen: 'control_simulation',
    setPredicting: 'predict',
    reset: 'control_simulation',
  },
  preferences: {
    setChartRange: 'change_settings',
    setNoLimits: 'change_settings',
    setExpectedCurve: 'change_settings',
    setPolarityNotation: 'change_settings',
    setExportStyle: 'change_settings',
    setCardShadows: 'change_settings',
    setTextSize: 'change_settings',
    setSidebarCollapsed: 'change_settings',
    setInspectorCollapsed: 'change_settings',
  },
  library: {
    save: 'internal: the open model saves itself',
    remove: 'organise_saved_models',
    moveTo: 'organise_saved_models',
    setPinned: 'organise_saved_models',
    setTitle: 'organise_saved_models',
    createFolder: 'organise_saved_models',
    renameFolder: 'organise_saved_models',
    deleteFolder: 'organise_saved_models',
  },
};

const methods = (state: object) =>
  Object.entries(state)
    .filter(([, v]) => typeof v === 'function')
    .map(([k]) => k);

const agency = () => structuredClone(BUILTIN_TEMPLATES.find((m) => m.meta.id === 'agency-growth-burnout')!);
const withMatrix = () => structuredClone(BUILTIN_TEMPLATES.find((m) => m.scenarioMatrix && m.scenarios.length > 1)!);

describe('the assistant can do what a person can do', () => {
  beforeEach(() => {
    st().loadModel(agency());
    useStudio.setState({ step: 'map' });
  });

  it('has an action for every way a person changes the studio', () => {
    const stores = { studio: st(), run: useRun.getState(), preferences: usePreferences.getState(), library: useLibrary.getState() };
    for (const [store, state] of Object.entries(stores))
      for (const method of methods(state)) {
        const target = COVERAGE[store][method];
        expect(target, `${store}.${method} has no assistant action (add one, or list it as internal with a reason)`).toBeTruthy();
        if (!target.startsWith('internal:')) expect(names.has(target), `${store}.${method} -> ${target}`).toBe(true);
      }
  });

  it('declares every action in a shape AI function calling accepts', () => {
    const decl = actionDeclarations();
    expect(decl.length).toBe(studioActions().length);
    expect(new Set(decl.map((d) => d.name)).size).toBe(decl.length);
    for (const d of decl) {
      expect(d.name).toMatch(/^[a-z_]{3,40}$/);
      expect(d.description.length).toBeGreaterThan(15);
      if ('parameters' in d) expect(d.parameters?.type).toBe('object');
    }
    expect(JSON.stringify(decl).length).toBeLessThan(32 * 1024);
    // Gemini refuses an object without properties and an enum on anything but a string.
    const walk = (schema: Record<string, unknown>, at: string) => {
      if (schema.type === 'object') expect(Object.keys((schema.properties as object) ?? {}).length, `${at} needs properties`).toBeGreaterThan(0);
      if (schema.enum) expect(schema.type, `${at} enum`).toBe('string');
      for (const [k, v] of Object.entries((schema.properties as Record<string, Record<string, unknown>>) ?? {})) walk(v, `${at}.${k}`);
      if (schema.items) walk(schema.items as Record<string, unknown>, `${at}[]`);
    };
    for (const d of decl) if ('parameters' in d && d.parameters) walk(d.parameters as unknown as Record<string, unknown>, d.name);
    expect(STUDIO_ACTIONS.length).toBeGreaterThan(25);
  });

  it('adds a variable and an arrow, each as one undo step, by name', async () => {
    const before = st().model.factors.length;
    const added = await runAction('add_variable', { name: 'Burnout risk', kind: 'stock', role: 'endogenous', start: 20, colour: 'coral', indicator: 'lower-is-better' });
    expect(added.ok).toBe(true);
    const f = st().model.factors.find((x) => x.label === 'Burnout risk')!;
    expect(f).toMatchObject({ kind: 'stock', role: 'dynamic', initial: 20, tint: 'coral', desirability: -1 });
    // A free spot: it lands on no other card.
    for (const o of st().model.factors) if (o.id !== f.id) expect(Math.abs(o.position.x - f.position.x) + Math.abs(o.position.y - f.position.y)).toBeGreaterThan(0);
    const from = st().model.factors[0].label;
    const link = await runAction('add_link', { from, to: 'burnout RISK', polarity: 'opposite', delay: 'long' });
    expect(link.ok).toBe(true);
    const l = st().model.links.find((x) => x.target === f.id)!;
    expect(l).toMatchObject({ polarity: -1, delay: 'long' });
    st().undo();
    expect(st().model.links.some((x) => x.target === f.id)).toBe(false);
    st().undo();
    expect(st().model.factors.length).toBe(before);
  });

  it('changes and deletes what it finds, and says so when it finds nothing', async () => {
    const f = st().model.factors[1];
    expect(await runAction('update_variable', { variable: f.label, name: 'Renamed', role: 'policy', start: 70 })).toMatchObject({ ok: true });
    expect(st().model.factors[1]).toMatchObject({ label: 'Renamed', role: 'lever', initial: 70 });
    const l = st().model.links[0];
    const from = st().model.factors.find((x) => x.id === l.source)!.label;
    const to = st().model.factors.find((x) => x.id === l.target)!.label;
    expect(await runAction('update_link', { from, to, polarity: 'opposite', strength: 'strong', rate: 25 })).toMatchObject({ ok: true });
    expect(st().model.links[0]).toMatchObject({ polarity: -1, strength: 'strong', rate: 25 });
    expect(await runAction('update_link', { from, to, effect: 'limit' })).toMatchObject({ ok: true });
    expect(st().model.links[0].limit).toBe(true);
    const read = (await runAction('read_model')) as { ok: boolean; result: { links: { effect?: string }[] } };
    expect(read.ok).toBe(true);
    expect(read.result.links[0].effect).toBe('limit');
    expect(await runAction('update_link', { from, to, effect: 'push' })).toMatchObject({ ok: true });
    expect(st().model.links[0].limit).toBeUndefined();
    expect((await runAction('update_link', { from, to, effect: 'brake' })).ok).toBe(false);
    expect(await runAction('delete_link', { from, to })).toMatchObject({ ok: true });
    const missing = await runAction('delete_variable', { variable: 'Nothing like this' });
    expect(missing.ok).toBe(false);
    expect(!missing.ok && missing.error).toContain('There is no variable');
    expect((await runAction('no_such_action')).ok).toBe(false);
  });

  it('simulates with a pulse and reports behaviour and dominance, and shows the run', async () => {
    const target = st().model.factors.find((f) => f.kind === 'stock') ?? st().model.factors[0];
    const res = await runAction('simulate', { pulses: [{ variable: target.label, time: 2, change: 30 }] });
    expect(res.ok).toBe(true);
    const r = (res as { result: { variables: Record<string, { samples: number[] }>; dominance: unknown[] } }).result;
    expect(Object.keys(r.variables)).toContain(target.label);
    expect(r.variables[target.label].samples).toHaveLength(13);
    expect(Array.isArray(r.dominance)).toBe(true);
    expect(useRun.getState()).toMatchObject({ open: true, playing: true });
    expect(useRun.getState().nudges).toHaveLength(1);
  });

  it('records a prediction with any of the nine shapes, and refuses an unknown one', async () => {
    const f = st().model.factors[0];
    for (const shape of ['rise', 'fall-rise', 'exponential-rise', 'exponential-fall', 's-curve', 'oscillation']) {
      expect(await runAction('predict', { variable: f.label, shape })).toMatchObject({ ok: true });
      expect(useRun.getState().prediction).toEqual({ factorId: f.id, shape });
    }
    expect((await runAction('predict', { variable: f.label, shape: 'spiral' })).ok).toBe(false);
  });

  it('names a loop, sets framing, and reads the model back in the studio\'s terms', async () => {
    expect(await runAction('name_loop', { loop: 'R1', name: 'Growth engine' })).toMatchObject({ ok: true });
    expect(await runAction('set_framing', { question: 'Why does growth stall?', horizon: 48, time_unit: 'Months' })).toMatchObject({ ok: true });
    const read = (await runAction('read_model')) as { ok: true; result: ReturnType<typeof import('./actions').describeModel> };
    expect(read.result.question).toBe('Why does growth stall?');
    expect(read.result.horizon).toBe(48);
    expect(read.result.loops.find((l) => l.code === 'R1')?.name).toBe('Growth engine');
    expect(read.result.links.every((l) => l.polarity === 'same' || l.polarity === 'opposite')).toBe(true);
  });

  it('adds and removes signposts on a scenario, at most five, and keeps them when the matrix changes (B-116)', async () => {
    st().loadModel(withMatrix());
    const m = st().model.scenarioMatrix!;
    const watched = st().model.factors.find((f) => f.id === m.x.factorId)!;
    expect(await runAction('add_signpost', { scenario: 'q2', text: 'Budgets rising', variable: watched.label, direction: 'above', threshold: 70 })).toMatchObject({ ok: true });
    expect(st().model.scenarioMatrix!.scenarios.q2.signposts).toEqual([{ text: 'Budgets rising', factorId: watched.id, direction: 'above', threshold: 70 }]);
    for (const n of [2, 3, 4, 5]) expect((await runAction('add_signpost', { scenario: 'q2', text: `Sign ${n}` })).ok).toBe(true);
    expect((await runAction('add_signpost', { scenario: 'q2', text: 'Sixth' })).ok).toBe(false);
    expect((await runAction('add_signpost', { scenario: 'q2', text: 'No number', variable: watched.label })).ok).toBe(false);
    expect(await runAction('set_scenario_matrix', { scenarios: { q2: { name: 'Boom' } } })).toMatchObject({ ok: true });
    expect(st().model.scenarioMatrix!.scenarios.q2.signposts).toHaveLength(5);
    expect(await runAction('remove_signpost', { scenario: 'Boom', signpost: 'Sign 3' })).toMatchObject({ ok: true });
    expect(await runAction('remove_signpost', { scenario: 'q2', signpost: '1' })).toMatchObject({ ok: true, result: { removed: 'Budgets rising' } });
    expect(st().model.scenarioMatrix!.scenarios.q2.signposts!.map((s) => s.text)).toEqual(['Sign 2', 'Sign 4', 'Sign 5']);
    expect((await runAction('remove_signpost', { scenario: 'q2', signpost: 'Nope' })).ok).toBe(false);
    const read = (await runAction('read_model')) as { ok: true; result: { scenarioMatrix: { scenarios: Record<string, { signposts: unknown[] }> } } };
    expect(read.result.scenarioMatrix.scenarios.q2.signposts).toHaveLength(3);
  });

  it('sets up scenarios and strategies and runs the wind tunnel', async () => {
    st().loadModel(withMatrix());
    const m = st().model;
    const external = m.factors.filter((f) => f.role === 'external');
    const lever = m.factors.find((f) => f.role === 'lever')!;
    expect(await runAction('set_scenario_matrix', { scenarios: { q1: { name: 'Calm seas' } } })).toMatchObject({ ok: true });
    expect(st().model.scenarioMatrix!.scenarios.q1.name).toBe('Calm seas');
    const bad = await runAction('set_scenario_matrix', { x: { variable: lever.label } });
    expect(bad.ok).toBe(false);
    expect(external.length).toBeGreaterThan(1);
    expect(await runAction('add_strategy', { name: 'Go big', values: [{ variable: lever.label, value: 90 }] })).toMatchObject({ ok: true });
    expect(st().model.scenarios.at(-1)).toMatchObject({ name: 'Go big', overrides: { [lever.id]: { initial: 90 } } });
    expect((await runAction('add_strategy', { name: 'Wrong', values: { [external[0].label]: 1 } })).ok).toBe(false);
    const tunnel = (await runAction('wind_tunnel')) as { ok: true; result: { ready: boolean; strategies: { strategy: string; verdict: string }[] } };
    expect(tunnel.result.ready).toBe(true);
    expect(tunnel.result.strategies.map((s) => s.strategy)).toContain('Go big');
    expect(await runAction('delete_strategy', { strategy: 'Go big' })).toMatchObject({ ok: true });
  });

  it('opens starters and new models, and changes settings', async () => {
    const list = (await runAction('list_starters')) as { ok: true; result: { id: string }[] };
    expect(list.result.length).toBeGreaterThanOrEqual(BUILTIN_TEMPLATES.length);
    expect(await runAction('open_starter', { starter: 'discount-death-spiral' })).toMatchObject({ ok: true });
    expect(st().model.meta.id).toBe('discount-death-spiral');
    expect(await runAction('new_model')).toMatchObject({ ok: true });
    expect(st().model.factors).toHaveLength(0);
    const settings = await runAction('change_settings', { arrow_marks: 's-o', chart_range: 'full', card_shadows: true });
    expect(settings, JSON.stringify(settings)).toMatchObject({ ok: true });
    expect(usePreferences.getState()).toMatchObject({ polarityNotation: 'senge', chartRange: 'full', cardShadows: true });
    // Export styling is for members whose plan includes it; nothing here allows it.
    expect((await runAction('change_settings', { export_theme: 'dark' })).ok).toBe(false);
  });
});
