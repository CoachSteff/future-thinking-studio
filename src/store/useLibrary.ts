import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { getEdition, type RecentModel } from '../edition';
import { normalizeModel } from '../engine/model';
import type { ScenarioModel } from '../engine/types';
import { renamed } from '../lib/rename';
import { editionStorage, newId, untitled, useStudio } from './useStudio';

export interface SavedModel {
  id: string;
  folderId: string | null;
  updatedAt: number;
  model: ScenarioModel;
  /** Shown under Pinned in the sidebar instead of Recent. */
  pinned?: boolean;
}

export interface LibraryFolder {
  id: string;
  name: string;
}

interface LibraryState {
  models: SavedModel[];
  folders: LibraryFolder[];
  save: (id: string, model: ScenarioModel) => void;
  remove: (id: string) => void;
  moveTo: (id: string, folderId: string | null) => void;
  setPinned: (id: string, pinned: boolean) => void;
  /** Renames a saved model without moving it up in Recent. */
  setTitle: (id: string, title: string) => void;
  createFolder: (name: string) => string;
  renameFolder: (id: string, name: string) => void;
  /** Its models stay, without a folder. */
  deleteFolder: (id: string) => void;
}

/** The models made in this browser, with one level of folders. An edition with `projects` keeps its own instead. */
export const useLibrary = create<LibraryState>()(
  persist(
    (set) => ({
      models: [],
      folders: [],
      save: (id, model) =>
        set((s) => {
          const existing = s.models.find((m) => m.id === id);
          const entry = { id, folderId: existing?.folderId ?? null, updatedAt: Date.now(), model, pinned: existing?.pinned };
          return { models: [entry, ...s.models.filter((m) => m.id !== id)] };
        }),
      remove: (id) => set((s) => ({ models: s.models.filter((m) => m.id !== id) })),
      moveTo: (id, folderId) => set((s) => ({ models: s.models.map((m) => (m.id === id ? { ...m, folderId } : m)) })),
      setPinned: (id, pinned) => set((s) => ({ models: s.models.map((m) => (m.id === id ? { ...m, pinned } : m)) })),
      setTitle: (id, title) =>
        set((s) => ({
          models: s.models.map((m) => (m.id === id ? { ...m, model: { ...m.model, meta: { ...m.model.meta, title } } } : m)),
        })),
      createFolder: (name) => {
        const id = newId('d');
        set((s) => ({ folders: [...s.folders, { id, name }] }));
        return id;
      },
      renameFolder: (id, name) => set((s) => ({ folders: s.folders.map((f) => (f.id === id ? { ...f, name } : f)) })),
      deleteFolder: (id) =>
        set((s) => ({
          folders: s.folders.filter((f) => f.id !== id),
          models: s.models.map((m) => (m.folderId === id ? { ...m, folderId: null } : m)),
        })),
    }),
    {
      name: 'fts-library',
      storage: createJSONStorage(() => editionStorage),
      skipHydration: true,
      // Saved models went through the same checks as a model file when they were opened; check again on load.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<LibraryState>;
        const models = (Array.isArray(p.models) ? p.models : []).flatMap((m) => {
          const model = m && normalizeModel(m.model);
          return model ? [{ ...m, model }] : [];
        });
        return { ...current, models, folders: Array.isArray(p.folders) ? p.folders : [] };
      },
    },
  ),
);

const toRecent = (m: SavedModel, untitledTitle: string): RecentModel => ({
  id: m.id,
  title: m.model.meta.title || untitledTitle,
  folderId: m.folderId,
  pinned: !!m.pinned,
});

/** The sidebar's Recent list: the newest models that are not pinned, at most eight. */
export const recentModels = (models: SavedModel[], untitledTitle: string, limit = 8): RecentModel[] =>
  models
    .filter((m) => !m.pinned)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, limit)
    .map((m) => toRecent(m, untitledTitle));

/** The sidebar's Pinned list, newest first and without a limit: pinning is a choice. */
export const pinnedModels = (models: SavedModel[], untitledTitle: string): RecentModel[] =>
  models
    .filter((m) => m.pinned)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((m) => toRecent(m, untitledTitle));

/**
 * Renames a saved model, from the sidebar menu. The open model is renamed in the studio too, or its next autosave
 * would bring the old name back. Returns false when the entry leaves the name as it was (empty or unchanged).
 */
export function renameModel(id: string, entry: string): boolean {
  const saved = useLibrary.getState().models.find((m) => m.id === id);
  const next = saved && renamed(entry, saved.model.meta.title);
  if (!next) return false;
  useLibrary.getState().setTitle(id, next);
  const studio = useStudio.getState();
  if (studio.docId === id) studio.patchModel({ meta: { ...studio.model.meta, title: next } });
  return true;
}

/**
 * Takes a model out of the library, from Projects or from the sidebar. The open model gives way to a blank canvas
 * first: it would otherwise save itself again on the next edit.
 */
export function deleteModel(id: string) {
  const studio = useStudio.getState();
  if (studio.docId === id) studio.loadModel(untitled());
  useLibrary.getState().remove(id);
}

/**
 * Deletes several models in one go, from the selection on Projects: each through `deleteModel`, or through the
 * edition's own `remove` when it keeps the models itself.
 */
export function deleteModels(ids: readonly string[]) {
  const remove = getEdition().projects?.actions?.remove ?? deleteModel;
  for (const id of new Set(ids)) remove(id);
}

/** Worth keeping: a blank canvas nobody touched would only clutter the list. */
const hasContent = (m: ScenarioModel) => m.factors.length > 0 || (m.notes?.length ?? 0) > 0;

/**
 * Keeps the open model in the library as it changes. Writes wait for a pause, so a drag does not save every
 * frame; switching to another model first saves the one being left.
 */
export function startAutosave() {
  if (getEdition().projects) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const saveOpen = () => {
    const { docId, model } = useStudio.getState();
    if (hasContent(model)) useLibrary.getState().save(docId, model);
  };
  // The model open from an earlier visit, or one that came in by link, belongs in the list too.
  saveOpen();
  useStudio.subscribe((state, prev) => {
    if (state.docId !== prev.docId) {
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
        if (hasContent(prev.model)) useLibrary.getState().save(prev.docId, prev.model);
      }
      // A starter, a file or a model from the list is in Recent as soon as it opens.
      saveOpen();
      return;
    }
    if (state.model === prev.model || !hasContent(state.model)) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      saveOpen();
    }, 600);
  });
  window.addEventListener('pagehide', () => timer && saveOpen());
}
