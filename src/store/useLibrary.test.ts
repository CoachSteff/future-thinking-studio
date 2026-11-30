import { describe, expect, it, vi } from 'vitest';
import { BUILTIN_TEMPLATES } from '../templates/starters';

// These tests run without a browser; the stores only need the address and an event hook.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, localStorage: storage });
const { useStudio } = await import('./useStudio');
const { deleteModel, recentModels, useLibrary } = await import('./useLibrary');

describe('Deleting a model from the library', () => {
  it('removes the open model from the library and Recent, and leaves an empty model open', () => {
    const [a, b] = BUILTIN_TEMPLATES;
    useLibrary.getState().save('m-keep', a);
    useLibrary.getState().save('m-open', b);
    useStudio.getState().loadModel(b, 'm-open');
    expect(recentModels(useLibrary.getState().models, 'Untitled').map((r) => r.id)).toContain('m-open');

    // The same function the sidebar menu and the Projects card call.
    deleteModel('m-open');

    const models = useLibrary.getState().models;
    expect(models.map((m) => m.id)).toEqual(['m-keep']);
    expect(recentModels(models, 'Untitled').map((r) => r.id)).toEqual(['m-keep']);
    const studio = useStudio.getState();
    expect(studio.docId).not.toBe('m-open');
    expect(studio.model.factors).toHaveLength(0);
  });

  it('leaves the open model alone when another one is deleted', () => {
    useStudio.getState().loadModel(useLibrary.getState().models[0].model, 'm-keep');
    useLibrary.getState().save('m-other', BUILTIN_TEMPLATES[0]);
    deleteModel('m-other');
    expect(useStudio.getState().docId).toBe('m-keep');
    expect(useLibrary.getState().models.map((m) => m.id)).toEqual(['m-keep']);
  });
});
