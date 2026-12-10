import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DrivingForce, ScenarioModel } from '../engine/types';
import { BUILTIN_TEMPLATES } from '../templates/starters';

// These tests run without a browser; the stores only need the address and an event hook.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, localStorage: storage });
const { useStudio } = await import('../store/useStudio');
const { normalizeModel, parseJson } = await import('../engine/model');
const { decodeModel, encodeModel, modelFileText } = await import('./share');
const { axisCandidates, forceTint, radarMarks, RADAR_R } = await import('./forces');
const { runAction } = await import('./actions');

const st = useStudio.getState;
const agency = () => structuredClone(BUILTIN_TEMPLATES.find((m) => m.meta.id === 'agency-growth-burnout')!);

const FORCES: DrivingForce[] = [
  { id: 'd1', name: 'Ageing population', category: 'social', kind: 'predetermined', impact: 4 },
  { id: 'd2', name: 'AI adoption', category: 'technological', kind: 'uncertainty', impact: 5 },
  { id: 'd3', name: 'Carbon tax', category: 'political', kind: 'uncertainty', impact: 2 },
];

/** The agency starter with forces, as a saved model would hold them after a normalise. */
const withForces = (forces = FORCES): ScenarioModel => normalizeModel({ ...agency(), forces })!;

describe('Driving forces in the model', () => {
  it('are read from a file and checked: unknown sectors, kinds and impacts get defaults, bad links go', () => {
    const m = normalizeModel({
      ...agency(),
      forces: [
        { id: 'a', name: 'x'.repeat(300), category: 'cosmic', kind: 'maybe', impact: 99, factorId: 'nope' },
        { id: 'a', name: 'Twin', category: 'economic', kind: 'predetermined', impact: 0.4 },
        'junk',
      ],
    })!;
    expect(m.forces).toEqual([
      { id: 'a', name: 'x'.repeat(120), category: 'social', kind: 'uncertainty', impact: 5 },
      { id: 'a-2', name: 'Twin', category: 'economic', kind: 'predetermined', impact: 1 },
    ]);
    expect('forces' in normalizeModel(agency())!).toBe(false);
  });

  it('survive the exported model file and its re-import', () => {
    const m = withForces();
    const back = normalizeModel(parseJson(modelFileText(m)));
    expect(back).toEqual(m);
    expect(back!.forces).toHaveLength(3);
  });

  it('survive the local save (the store reads its saved copy back through normalizeModel)', () => {
    st().loadModel(withForces());
    const saved = JSON.parse(JSON.stringify(st().model));
    expect(normalizeModel(saved)).toEqual(st().model);
  });

  it('travel in slot 9 of a share link, after the notes', async () => {
    const m = withForces();
    const code = await encodeModel(m);
    expect(await decodeModel(code)).toEqual(m);
    const bytes = await new Response(
      new Blob([Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw')),
    ).text();
    const packed = JSON.parse(bytes) as unknown[];
    expect(packed).toHaveLength(10);
    expect(packed[8]).toBe(0);
    expect(packed[9]).toEqual([
      ['d1', 'Ageing population', 'social', 0, 4],
      ['d2', 'AI adoption', 'technological', 1, 5],
      ['d3', 'Carbon tax', 'political', 1, 2],
    ]);
  });

  it('keep a placed force linked through a share link, beside text boxes', async () => {
    const base = withForces();
    const m = normalizeModel({
      ...base,
      notes: [{ id: 'n1', text: 'hi', position: { x: 1, y: 2 }, width: 220 }],
      forces: base.forces!.map((f, i) => (i === 1 ? { ...f, factorId: base.factors[0].id } : f)),
    })!;
    expect(m.forces![1].factorId).toBe(base.factors[0].id);
    expect(await decodeModel(await encodeModel(m))).toEqual(m);
  });

  it('leave a share code without forces exactly as before', async () => {
    const plain = normalizeModel(agency())!;
    expect(await encodeModel(plain)).toBe(await encodeModel({ ...plain, forces: [] }));
  });

  it('lose their link when the variable is deleted, so they can be placed again', () => {
    st().loadModel(withForces());
    const placed = st().placeForce('d2')!;
    st().deleteFactor(placed.factorId);
    expect(st().model.forces!.find((f) => f.id === 'd2')!.factorId).toBeUndefined();
  });
});

describe('Placing a force on the map', () => {
  beforeEach(() => {
    st().loadModel(withForces());
    useStudio.setState({ step: 'map' });
  });

  it('adds an exogenous variable without causes, linked to the force, and a second click goes to it', () => {
    const before = st().model.factors.length;
    const first = st().placeForce('d2')!;
    expect(first.created).toBe(true);
    const m = st().model;
    const variable = m.factors.find((f) => f.id === first.factorId)!;
    expect(m.factors).toHaveLength(before + 1);
    expect(variable).toMatchObject({ label: 'AI adoption', role: 'external' });
    expect(m.links.some((l) => l.target === variable.id)).toBe(false);
    expect(m.forces!.find((f) => f.id === 'd2')!.factorId).toBe(variable.id);
    expect(st().selection).toEqual({ kind: 'factor', id: variable.id });

    const pastLength = st().past.length;
    useStudio.setState({ step: 'futures' });
    const second = st().placeForce('d2')!;
    expect(second).toEqual({ factorId: variable.id, created: false });
    expect(st().model.factors).toHaveLength(before + 1);
    expect(st().past.length).toBe(pastLength);
    expect(st().selection).toEqual({ kind: 'factor', id: variable.id });
    expect(st().step).toBe('map');
  });

  it('from the Driving forces step, switches to Models with the new variable selected', () => {
    useStudio.setState({ step: 'forces' });
    const placed = st().placeForce('d2')!;
    expect(st().step).toBe('map');
    expect(st().selection).toEqual({ kind: 'factor', id: placed.factorId });
  });

  it('links a variable that already carries the name instead of adding a second one', () => {
    const existing = st().model.factors[0];
    st().updateForce('d1', { name: existing.label.toUpperCase() });
    const placed = st().placeForce('d1')!;
    expect(placed).toEqual({ factorId: existing.id, created: false });
    expect(st().model.factors.filter((f) => f.label.toLowerCase() === existing.label.toLowerCase())).toHaveLength(1);
  });

  it('is one undo step', () => {
    const before = st().model;
    st().placeForce('d3');
    st().undo();
    expect(st().model).toEqual(before);
  });
});

describe('The scenario axis picker', () => {
  it('lists exogenous variables placed from critical uncertainties first, highest impact first', () => {
    st().loadModel(withForces());
    const exoBefore = st().model.factors.filter((f) => f.role === 'external').map((f) => f.id);
    const low = st().placeForce('d3')!.factorId; // uncertainty, impact 2
    const pre = st().placeForce('d1')!.factorId; // predetermined, impact 4
    const high = st().placeForce('d2')!.factorId; // uncertainty, impact 5
    const order = axisCandidates(st().model);
    expect(order.map((c) => c.factor.id)).toEqual([high, low, ...exoBefore, pre]);
    expect(order.map((c) => c.uncertainty)).toEqual([true, true, ...exoBefore.map(() => false), false]);
  });

  it('keeps map order when no force is placed', () => {
    const m = withForces();
    expect(axisCandidates(m).map((c) => c.factor.id)).toEqual(m.factors.filter((f) => f.role === 'external').map((f) => f.id));
  });
});

describe('The radar', () => {
  it('puts each force in its STEEP sector, closer to the centre the higher its impact', () => {
    const marks = radarMarks([...FORCES, { id: 'd4', name: 'Low', category: 'social', kind: 'uncertainty', impact: 1 }]);
    const at = (id: string) => marks.find((m) => m.force.id === id)!;
    const radius = (id: string) => Math.hypot(at(id).x, at(id).y);
    expect(radius('d2')).toBeLessThan(radius('d3'));
    expect(radius('d4')).toBeLessThan(RADAR_R);
    expect(radius('d2')).toBeGreaterThan(0);
    // Clockwise from the top: social in the first fifth, technological in the second, political in the last.
    const sector = (id: string) => Math.floor((((Math.atan2(at(id).y, at(id).x) + Math.PI / 2) / (2 * Math.PI)) * 5 + 5) % 5);
    expect([sector('d1'), sector('d4'), sector('d2'), sector('d3')]).toEqual([0, 0, 1, 4]);
  });
});

describe('The assistant and driving forces', () => {
  beforeEach(() => st().loadModel(agency()));

  it('adds, edits, places and deletes a force', async () => {
    const added = (await runAction('add_force', { name: 'Remote work', category: 'social', kind: 'uncertainty', impact: 4 })) as { ok: boolean; result: { id: string } };
    expect(added.ok).toBe(true);
    expect(st().model.forces).toEqual([{ id: added.result.id, name: 'Remote work', category: 'social', kind: 'uncertainty', impact: 4 }]);
    expect((await runAction('update_force', { force: 'remote work', category: 'economic', impact: 9 })).ok).toBe(true);
    expect(st().model.forces![0]).toMatchObject({ category: 'economic', impact: 5 });
    const placed = (await runAction('place_force', { force: 'Remote work' })) as { ok: boolean; result: { variable: string; created: boolean } };
    expect(placed.result).toEqual({ variable: 'Remote work', created: true });
    const again = (await runAction('place_force', { force: 'Remote work' })) as { result: { created: boolean } };
    expect(again.result.created).toBe(false);
    const read = (await runAction('read_model', {})) as { result: { drivingForces: unknown[] } };
    expect(read.result.drivingForces).toEqual([{ id: added.result.id, name: 'Remote work', category: 'economic', kind: 'uncertainty', impact: 5, colour: 'none', variable: 'Remote work' }]);
    expect((await runAction('update_force', { force: 'Nope', impact: 2 })).ok).toBe(false);
    expect((await runAction('add_force', { name: 'X', category: 'cosmic' })).ok).toBe(false);
    expect((await runAction('delete_force', { force: 'Remote work' })).ok).toBe(true);
    expect(st().model.forces).toBeUndefined();
    expect(st().model.factors.some((f) => f.label === 'Remote work')).toBe(true);
  });
});

describe('Force colours (B-143)', () => {
  beforeEach(() => st().loadModel(withForces()));
  const force = (id: string) => st().model.forces!.find((f) => f.id === id)!;
  const variableOf = (id: string) => st().model.factors.find((x) => x.id === force(id).factorId)!;

  it('a placed force has no colour of its own: it shows and sets its variable\'s tint', () => {
    const { factorId } = st().placeForce('d2')!;
    st().updateForce('d2', { tint: 'teal' });
    expect(force('d2').tint).toBeUndefined();
    expect(variableOf('d2').tint).toBe('teal');
    expect(forceTint(force('d2'), st().model.factors)).toBe('teal');
    st().updateFactor(factorId, { tint: 'coral' });
    expect(forceTint(force('d2'), st().model.factors)).toBe('coral');
    const past = st().past.length;
    st().updateForce('d2', { tint: 'none', impact: 2 });
    expect(st().past.length).toBe(past + 1);
    expect(variableOf('d2').tint).toBe('none');
    expect(force('d2').impact).toBe(2);
  });

  it('an unplaced force keeps its own colour, which its variable takes when placed', () => {
    st().updateForce('d3', { tint: 'amber' });
    expect(force('d3').tint).toBe('amber');
    expect(forceTint(force('d3'), st().model.factors)).toBe('amber');
    st().updateForce('d3', { tint: 'none' });
    expect('tint' in force('d3')).toBe(false);
    st().updateForce('d3', { tint: 'pink' });
    st().placeForce('d3');
    expect(variableOf('d3').tint).toBe('pink');
    expect('tint' in force('d3')).toBe(false);
  });

  it('a variable of the same name takes the force\'s colour when the force is linked to it', () => {
    const existing = st().model.factors[0];
    st().updateForce('d1', { name: existing.label, tint: 'purple' });
    st().placeForce('d1');
    expect(st().model.factors[0].tint).toBe('purple');
  });

  it('survive the local save, the model file and a share link', async () => {
    st().updateForce('d1', { tint: 'green' });
    st().placeForce('d2');
    st().updateForce('d2', { tint: 'blue' });
    const m = st().model;
    expect(normalizeModel(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(normalizeModel(parseJson(modelFileText(m)))).toEqual(m);
    const back = (await decodeModel(await encodeModel(m)))!;
    expect(back.forces).toEqual(m.forces);
    expect(back.forces!.map((f) => forceTint(f, back.factors))).toEqual(['green', 'blue', 'none']);
  });

  it('a file cannot give a placed force a second colour, nor an unknown one', () => {
    const m = normalizeModel({
      ...agency(),
      forces: [
        { id: 'a', name: 'A', category: 'social', kind: 'uncertainty', impact: 3, factorId: agency().factors[0].id, tint: 'blue' },
        { id: 'b', name: 'B', category: 'social', kind: 'uncertainty', impact: 3, tint: 'neon' },
        { id: 'c', name: 'C', category: 'social', kind: 'uncertainty', impact: 3, tint: 'none' },
      ],
    })!;
    expect(m.forces!.every((f) => !('tint' in f))).toBe(true);
  });

  it('the assistant sets a force\'s colour and reads it back', async () => {
    const added = (await runAction('add_force', { name: 'Remote work', colour: 'yellow' })) as { ok: boolean; result: { id: string } };
    expect(added.ok).toBe(true);
    expect(force(added.result.id).tint).toBe('yellow');
    await runAction('place_force', { force: 'Remote work' });
    expect((await runAction('update_force', { force: 'Remote work', colour: 'coral' })).ok).toBe(true);
    expect(variableOf(added.result.id).tint).toBe('coral');
    const read = (await runAction('read_model', {})) as { result: { drivingForces: { name: string; colour: string }[] } };
    expect(read.result.drivingForces.find((f) => f.name === 'Remote work')!.colour).toBe('coral');
    expect((await runAction('update_force', { force: 'Remote work', colour: 'neon' })).ok).toBe(false);
  });
});

describe('Sector labels on the radar', () => {
  it('give every STEEP sector its own abbreviation in every language, so Economic and Environmental differ', async () => {
    const { STEEP } = await import('../engine/types');
    const { en, fr, nl } = await import('../i18n/messages');
    for (const [lang, cat] of Object.entries({ nl, en, fr }) as [string, Record<string, string>][]) {
      const short = STEEP.map((c) => cat[`forces.short.${c}`]);
      expect(new Set(short).size, `${lang}: ${short.join(' ')}`).toBe(STEEP.length);
    }
  });
});
