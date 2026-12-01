import { describe, expect, it, vi } from 'vitest';
import { BUILTIN_TEMPLATES } from '../templates/starters';

// These tests run without a browser; the store only needs the address and an event hook.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, localStorage: storage });
const { useStudio } = await import('./useStudio');

describe('Renaming a variable in place on its card', () => {
  it('renames it in every formula that uses it, with the same patch as the side panel', () => {
    const template = BUILTIN_TEMPLATES.find((m) => m.factors.some((f) => f.formula?.includes('[Active clients]')))!;
    useStudio.getState().loadModel(template, 'm-rename');
    const id = useStudio.getState().model.factors.find((f) => f.label === 'Active clients')!.id;
    const users = useStudio.getState().model.factors.filter((f) => f.formula?.includes('[Active clients]')).map((f) => f.id);
    expect(users.length).toBeGreaterThan(0);

    // What the map step does when the card's name field is saved (Canvas onRename).
    useStudio.getState().updateFactor(id, { label: 'Clients on contract' });

    const model = useStudio.getState().model;
    expect(model.factors.find((f) => f.id === id)!.label).toBe('Clients on contract');
    for (const uid of users) {
      const formula = model.factors.find((f) => f.id === uid)!.formula!;
      expect(formula).toContain('[Clients on contract]');
      expect(formula).not.toContain('[Active clients]');
    }

    // One undo brings the old name back everywhere.
    useStudio.getState().undo();
    const back = useStudio.getState().model;
    expect(back.factors.find((f) => f.id === id)!.label).toBe('Active clients');
    expect(back.factors.filter((f) => f.formula?.includes('[Active clients]')).map((f) => f.id)).toEqual(users);
  });
});
