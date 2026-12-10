import { describe, expect, it, vi } from 'vitest';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { AGENCY, starterById } from '../templates/byId';

// These tests run without a browser; the stores only need the address and an event hook.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, localStorage: storage });
const { useStudio } = await import('./useStudio');
const { deleteModel, deleteModels, pinnedModels, recentModels, renameModel, useLibrary } = await import('./useLibrary');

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
    useLibrary.getState().save('m-other', starterById(AGENCY));
    deleteModel('m-other');
    expect(useStudio.getState().docId).toBe('m-keep');
    expect(useLibrary.getState().models.map((m) => m.id)).toEqual(['m-keep']);
  });
});

describe('Deleting several models at once', () => {
  it('deletes three models in one call, the open one among them, and keeps the rest', () => {
    useLibrary.setState({ models: [], folders: [] });
    const [a, b, c] = BUILTIN_TEMPLATES;
    for (const id of ['s-1', 's-2', 's-3', 's-4', 's-5']) useLibrary.getState().save(id, a);
    useLibrary.getState().save('s-2', b);
    useStudio.getState().loadModel(c, 's-3');

    deleteModels(['s-1', 's-3', 's-5']);

    expect(useLibrary.getState().models.map((m) => m.id).sort()).toEqual(['s-2', 's-4']);
    const studio = useStudio.getState();
    expect(studio.docId).not.toBe('s-3');
    expect(studio.model.factors).toHaveLength(0);
  });
});

describe('The sidebar menu: pin, rename and move', () => {
  const ids = (list: { id: string }[]) => list.map((m) => m.id);

  it('pins a model above Recent and unpins it back', () => {
    useLibrary.setState({ models: [], folders: [] });
    const [a, b] = BUILTIN_TEMPLATES;
    useLibrary.getState().save('p-a', a);
    useLibrary.getState().save('p-b', b);

    useLibrary.getState().setPinned('p-a', true);
    let models = useLibrary.getState().models;
    expect(ids(pinnedModels(models, 'Untitled'))).toEqual(['p-a']);
    expect(ids(recentModels(models, 'Untitled'))).toEqual(['p-b']);
    expect(pinnedModels(models, 'Untitled')[0].pinned).toBe(true);

    // An autosave of the pinned model keeps it pinned.
    useLibrary.getState().save('p-a', a);
    expect(ids(pinnedModels(useLibrary.getState().models, 'Untitled'))).toEqual(['p-a']);

    useLibrary.getState().setPinned('p-a', false);
    models = useLibrary.getState().models;
    expect(pinnedModels(models, 'Untitled')).toEqual([]);
    expect(ids(recentModels(models, 'Untitled'))).toEqual(['p-a', 'p-b']);
  });

  it('keeps a pinned model pinned across a reload of the library', async () => {
    useLibrary.setState({ models: [], folders: [] });
    useLibrary.getState().save('p-keep', starterById(AGENCY));
    useLibrary.getState().setPinned('p-keep', true);
    const stored = memory.get('fts-library')!;
    expect(stored).toContain('"pinned":true');

    // A reload: the page starts empty and reads back what the browser kept.
    useLibrary.setState({ models: [], folders: [] });
    memory.set('fts-library', stored);
    await useLibrary.persist.rehydrate();
    expect(ids(pinnedModels(useLibrary.getState().models, 'Untitled'))).toEqual(['p-keep']);
  });

  it('leaves no Pinned list when the pinned model is deleted', () => {
    deleteModel('p-keep');
    expect(pinnedModels(useLibrary.getState().models, 'Untitled')).toEqual([]);
  });

  it('renames a saved model, and the open model in the studio too', () => {
    useLibrary.setState({ models: [], folders: [] });
    const [a, b] = BUILTIN_TEMPLATES;
    useLibrary.getState().save('r-shut', a);
    useLibrary.getState().save('r-open', b);
    useStudio.getState().loadModel(b, 'r-open');

    expect(renameModel('r-shut', '  Climate plan  ')).toBe(true);
    expect(useLibrary.getState().models.find((m) => m.id === 'r-shut')?.model.meta.title).toBe('Climate plan');

    expect(renameModel('r-open', 'Open one')).toBe(true);
    expect(useLibrary.getState().models.find((m) => m.id === 'r-open')?.model.meta.title).toBe('Open one');
    expect(useStudio.getState().model.meta.title).toBe('Open one');
    expect(recentModels(useLibrary.getState().models, 'Untitled').map((r) => r.title)).toContain('Open one');

    // An empty or unchanged entry keeps the name, as in the title field.
    expect(renameModel('r-open', '   ')).toBe(false);
    expect(renameModel('r-open', 'Open one')).toBe(false);
    expect(useStudio.getState().model.meta.title).toBe('Open one');
  });

  it('moves a model into a folder and back out', () => {
    const folder = useLibrary.getState().createFolder('Client work');
    useLibrary.getState().moveTo('r-shut', folder);
    expect(useLibrary.getState().models.find((m) => m.id === 'r-shut')?.folderId).toBe(folder);
    expect(recentModels(useLibrary.getState().models, 'Untitled').find((r) => r.id === 'r-shut')?.folderId).toBe(folder);
    useLibrary.getState().moveTo('r-shut', null);
    expect(useLibrary.getState().models.find((m) => m.id === 'r-shut')?.folderId).toBeNull();
  });
});

describe('The sidebar menu labels', () => {
  it('exist in NL, EN and FR', async () => {
    const { en, fr, nl } = await import('../i18n/messages');
    const keys = ['shell.pinned', 'shell.menu.pin', 'shell.menu.unpin', 'shell.menu.rename', 'shell.menu.move', 'shell.menu.noFolders', 'shell.menu.delete', 'shell.menu.renameField'];
    for (const cat of [nl, en, fr] as Record<string, string>[]) for (const k of keys) expect(cat[k]?.trim(), k).toBeTruthy();
    expect(new Set([nl, en, fr].map((c) => (c as Record<string, string>)['shell.menu.move'])).size).toBe(3);
  });
});

describe('Limit arrows in the library (B-065)', () => {
  it('survive saving and reloading the library', async () => {
    useLibrary.setState({ models: [], folders: [] });
    const base = starterById(AGENCY);
    const model = { ...base, links: base.links.map((l, i) => (i === 0 ? { ...l, limit: true } : l)) };
    useLibrary.getState().save('lim', model);
    // What the browser keeps, read back into an emptied store the way a reload does.
    const stored = memory.get('fts-library')!;
    expect(stored).toContain('"limit":true');
    useLibrary.setState({ models: [], folders: [] });
    memory.set('fts-library', stored);
    await useLibrary.persist.rehydrate();
    const back = useLibrary.getState().models.find((m) => m.id === 'lim')!;
    expect(back.model.links[0].limit).toBe(true);
    expect(back.model.links.filter((l) => l.limit)).toHaveLength(1);
  });
});
