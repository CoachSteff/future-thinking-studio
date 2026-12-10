import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { getEdition } from '../edition';
import { freeSpot, newLink } from '../canvas/geometry';
import { renameInFormula, sameName } from '../engine/formula';
import { normalizeModel, tidyReferences } from '../engine/model';
import type { CanvasNote, CausalLink, DrivingForce, Factor, ScenarioModel } from '../engine/types';
import type { Cards } from '../lib/clipboard';
import { isStepId, type StepId } from '../lib/steps';
import { translate } from '../i18n';
import { useLocale } from '../i18n/locale';
import { useRun } from './useRun';

export function blankModel(title = 'Untitled model'): ScenarioModel {
  return {
    schemaVersion: '2.0.0',
    meta: { id: 'blank', title, description: '', timeUnit: 'Months', horizon: 24, dt: 0.1, engine: 'stock-flow' },
    factors: [],
    links: [],
    loopLabels: {},
    scenarios: [{ id: 'baseline', name: 'Baseline', colorIndex: 0, overrides: {} }],
    walkthrough: [],
  };
}

/** For a loop, `id` is the loop's key (its variable ids). */
export type Selection = { kind: 'factor' | 'link' | 'note' | 'loop'; id: string } | null;

/** Several cards picked at once with the selection box: the variables, text boxes and the arrows between them. */
export interface Group {
  factors: string[];
  notes: string[];
  links: string[];
}

/** The arrows whose both ends are among the given variables. */
export const linksBetween = (model: ScenarioModel, factorIds: string[]) => {
  const ids = new Set(factorIds);
  return model.links.filter((l) => ids.has(l.source) && ids.has(l.target)).map((l) => l.id);
};

const pickStorage = () => (getEdition().persistLocally === false ? sessionStorage : localStorage);
// Sandboxed frames, strict privacy modes and a full disk make storage throw; the studio then simply keeps no copy.
export const editionStorage: StateStorage = {
  getItem: (name) => {
    try {
      return pickStorage().getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      pickStorage().setItem(name, value);
    } catch {
      /* not saved */
    }
  },
  removeItem: (name) => {
    try {
      pickStorage().removeItem(name);
    } catch {
      /* nothing to remove */
    }
  },
};

/** An edition's extra screen in the address: #/x-<id>. */
const screenFromHash = (): string | null => {
  const id = window.location.hash.replace(/^#\/?/, '');
  if (!id.startsWith('x-')) return null;
  return getEdition().screens?.some((s) => s.id === id.slice(2)) ? id.slice(2) : null;
};

const stepFromHash = (): StepId | null => {
  const id = window.location.hash.replace(/^#\/?/, '');
  // Simulation and feedback loops used to be steps of their own; both now live on the causal loop diagram.
  if (id === 'run' || id === 'loops') return 'map';
  // Framing used to be a step: its fields are in the side panel now, its starter gallery under Projects.
  if (id === 'frame') return 'projects';
  return isStepId(id) ? id : null;
};

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const HISTORY_LIMIT = 100;
/** A blank model titled in the interface language. */
export const untitled = () => blankModel(translate(useLocale.getState().locale, 'frame.blank.untitled'));

interface StudioState {
  step: StepId;
  model: ScenarioModel;
  /** Which saved model this is (see `useLibrary`); a new model, a starter or an opened file gets a fresh one. */
  docId: string;
  selection: Selection;
  /** Several cards selected with the box; `selection` is then null. */
  group: Group | null;
  /** Present mode on a projector: sidebar and top bar hidden, browser in full screen where allowed. */
  presenting: boolean;
  setPresenting: (presenting: boolean) => void;
  past: ScenarioModel[];
  future: ScenarioModel[];
  setStep: (step: StepId) => void;
  /** An edition's extra screen (see `Edition.screens`) shown instead of the step, or null. */
  screen: string | null;
  setScreen: (screen: string) => void;
  /** Reads the step or extra screen from the address again; `mount()` calls it once the edition is known. */
  syncAddress: () => void;
  /** Opens a model; pass `docId` to reopen a saved one, leave it out to start a new saved copy. */
  loadModel: (model: ScenarioModel, docId?: string) => void;
  /** A blank canvas on the diagram. */
  newModel: () => void;
  select: (selection: Selection) => void;
  /** Selects several cards; one card alone becomes a plain selection, nothing clears both. */
  selectGroup: (factorIds: string[], noteIds: string[]) => void;
  /** Places several cards at once without a history entry (a group drag pushes one snapshot when it ends). */
  placeCards: (factors: Record<string, { x: number; y: number }>, notes: Record<string, { x: number; y: number }>) => void;
  /** Moves the selected group by a step, as one undo step (arrow keys). */
  nudgeGroup: (dx: number, dy: number) => void;
  /** Deletes the selected group, with every arrow to or from its variables, as one undo step. */
  deleteGroup: () => void;
  /** Saves a snapshot for undo; call before a change that bypasses `edit` (a drag). */
  pushHistory: (snapshot: ScenarioModel) => void;
  /** Moves a factor without a history entry; the drag pushes one snapshot when it ends. */
  moveFactor: (id: string, position: { x: number; y: number }) => void;
  /** Live shape while a handle is dragged; no history entry (the drag pushes one snapshot). */
  setLinkShape: (id: string, shape: { curvature: number; skew: number }) => void;
  addFactor: (position: { x: number; y: number }, label: string) => string;
  updateFactor: (id: string, patch: Partial<Factor>) => void;
  deleteFactor: (id: string) => void;
  /** A new arrow. A bullet given here is kept; a missing one is picked automatically. */
  addLink: (source: string, target: string, ports?: { sourcePort?: string; targetPort?: string }) => void;
  /** Moves one end of an arrow to another bullet, possibly on another card. Refuses loops onto itself and duplicates. */
  redockLink: (id: string, end: 'source' | 'target', factorId: string, port?: string) => void;
  updateLink: (id: string, patch: Partial<CausalLink>) => void;
  deleteLink: (id: string) => void;
  /** A new commentary text box, selected and ready to type in. */
  addNote: (position: { x: number; y: number }, text: string) => string;
  updateNote: (id: string, patch: Partial<CanvasNote>) => void;
  /** Moves or resizes a text box without a history entry; the drag pushes one snapshot when it ends. */
  placeNote: (id: string, patch: Partial<Pick<CanvasNote, 'position' | 'width'>>) => void;
  deleteNote: (id: string) => void;
  /**
   * Adds copied cards with fresh ids, shifted by `offset` so they do not hide the originals, as one undo step.
   * The arrows between them come along; the first card is selected.
   */
  pasteCards: (cards: Cards, offset: { x: number; y: number }) => void;
  /** A new driving force in the framing panel (B-117); returns its id. */
  addForce: (force?: Partial<Omit<DrivingForce, 'id' | 'factorId'>>) => string;
  /** A `tint` on a placed force colours its variable instead, since the force shows its variable's colour (B-143). */
  updateForce: (id: string, patch: Partial<Omit<DrivingForce, 'id' | 'factorId'>>) => void;
  /** Deletes a driving force; a variable placed from it stays on the map. */
  deleteForce: (id: string) => void;
  /**
   * Places a driving force on the map as an exogenous variable without causes, linked to the force, as one undo
   * step, then shows it selected on the map. A force that already has its variable selects it instead and adds nothing. A variable of the
   * same name is linked instead of a second one, since formulas tell variables apart by name.
   */
  placeForce: (id: string) => { factorId: string; created: boolean } | null;
  /** Replaces parts of the model (scenario matrix, strategies) as one undo step. */
  patchModel: (patch: Partial<ScenarioModel>) => void;
  /** Names a feedback loop (empty removes the name). */
  setLoopLabel: (key: string, label: string) => void;
  undo: () => void;
  redo: () => void;
}

/**
 * The step lives in the URL hash (#/map) so the back button works; the model autosaves locally.
 * Every edit goes through `edit`, which records one undo step.
 */
export const useStudio = create<StudioState>()(
  persist(
    (set, get) => {
      const edit = (fn: (m: ScenarioModel) => ScenarioModel) => {
        const { model, past } = get();
        set({ model: fn(model), past: [...past, model].slice(-HISTORY_LIMIT), future: [] });
      };
      return {
        step: stepFromHash() ?? 'map',
        // A first visit starts on a blank canvas; starter models are under Projects.
        model: untitled(),
        docId: newId('m'),
        selection: null,
        group: null,
        presenting: false,
        setPresenting: (presenting) => set({ presenting }),
        past: [],
        future: [],
        setStep: (step) => {
          if (stepFromHash() !== step || screenFromHash()) window.location.hash = `/${step}`;
          set({ step, screen: null, selection: null, group: null });
        },
        screen: screenFromHash(),
        setScreen: (screen) => {
          if (screenFromHash() !== screen) window.location.hash = `/x-${screen}`;
          set({ screen, selection: null, group: null });
        },
        syncAddress: () => set((s) => ({ step: stepFromHash() ?? s.step, screen: screenFromHash() })),
        loadModel: (model, docId) => {
          // A run, its pulses and its prediction belong to the model they were made on.
          useRun.getState().reset();
          // Whatever its source, a model is checked and brought to the current schema before it opens.
          const checked = normalizeModel(structuredClone(model)) ?? structuredClone(model);
          set({ model: checked, docId: docId ?? newId('m'), selection: null, group: null, past: [], future: [] });
        },
        newModel: () => {
          get().loadModel(untitled());
          get().setStep('map');
        },
        select: (selection) => set({ selection, group: null }),
        selectGroup: (factorIds, noteIds) => {
          if (factorIds.length + noteIds.length <= 1) {
            const one: Selection = factorIds[0] ? { kind: 'factor', id: factorIds[0] } : noteIds[0] ? { kind: 'note', id: noteIds[0] } : null;
            set({ selection: one, group: null });
            return;
          }
          set({ selection: null, group: { factors: factorIds, notes: noteIds, links: linksBetween(get().model, factorIds) } });
        },
        placeCards: (factors, notes) =>
          set((s) => ({
            model: {
              ...s.model,
              factors: s.model.factors.map((f) => (factors[f.id] ? { ...f, position: factors[f.id] } : f)),
              notes: s.model.notes?.map((n) => (notes[n.id] ? { ...n, position: notes[n.id] } : n)),
            },
          })),
        nudgeGroup: (dx, dy) => {
          const g = get().group;
          if (!g) return;
          const move = (p: { x: number; y: number }) => ({ x: p.x + dx, y: p.y + dy });
          edit((m) => ({
            ...m,
            factors: m.factors.map((f) => (g.factors.includes(f.id) ? { ...f, position: move(f.position) } : f)),
            notes: m.notes?.map((n) => (g.notes.includes(n.id) ? { ...n, position: move(n.position) } : n)),
          }));
        },
        deleteGroup: () => {
          const g = get().group;
          if (!g) return;
          const gone = new Set(g.factors);
          edit((m) =>
            tidyReferences({
              ...m,
              factors: m.factors.filter((f) => !gone.has(f.id)),
              links: m.links.filter((l) => !gone.has(l.source) && !gone.has(l.target)),
              notes: m.notes?.filter((n) => !g.notes.includes(n.id)),
            }),
          );
          set({ selection: null, group: null });
        },
        pushHistory: (snapshot) => set((s) => ({ past: [...s.past, snapshot].slice(-HISTORY_LIMIT), future: [] })),
        moveFactor: (id, position) =>
          set((s) => ({
            model: { ...s.model, factors: s.model.factors.map((f) => (f.id === id ? { ...f, position } : f)) },
          })),
        setLinkShape: (id, shape) =>
          set((s) => ({
            model: { ...s.model, links: s.model.links.map((l) => (l.id === id ? { ...l, ...shape } : l)) },
          })),
        addFactor: (position, label) => {
          const id = newId('f');
          edit((m) => ({
            ...m,
            factors: [
              ...m.factors,
              { id, label, role: 'dynamic', tint: 'none', initial: 50, inertia: 2, position, pinnedToChart: true },
            ],
          }));
          set({ group: null, selection: { kind: 'factor', id } });
          return id;
        },
        updateFactor: (id, patch) =>
          edit((m) => {
            const old = m.factors.find((f) => f.id === id);
            let factors = m.factors.map((f) => (f.id === id ? { ...f, ...patch } : f));
            // A renamed variable keeps every formula that uses it working.
            if (old && patch.label !== undefined && patch.label !== old.label) {
              const rename = (name: string) => (sameName(name, old.label) ? patch.label! : null);
              factors = factors.map((f) => (f.formula ? { ...f, formula: renameInFormula(f.formula, rename) } : f));
            }
            const next = { ...m, factors };
            return patch.role ? tidyReferences(next) : next;
          }),
        deleteFactor: (id) => {
          edit((m) =>
            tidyReferences({
              ...m,
              factors: m.factors.filter((f) => f.id !== id),
              links: m.links.filter((l) => l.source !== id && l.target !== id),
            }),
          );
          set({ selection: null, group: null });
        },
        addLink: (source, target, ports = {}) => {
          const { model } = get();
          if (source === target) return;
          const existing = model.links.find((l) => l.source === source && l.target === target);
          if (existing) {
            set({ group: null, selection: { kind: 'link', id: existing.id } });
            return;
          }
          const id = newId('l');
          edit((m) => ({ ...m, links: [...m.links, newLink(id, source, target, ports)] }));
          set({ group: null, selection: { kind: 'link', id } });
        },
        redockLink: (id, end, factorId, port) => {
          const { model } = get();
          const link = model.links.find((l) => l.id === id);
          if (!link) return;
          const next =
            end === 'source'
              ? { ...link, source: factorId, sourcePort: port }
              : { ...link, target: factorId, targetPort: port };
          if (next.source === next.target) return;
          if (model.links.some((l) => l.id !== id && l.source === next.source && l.target === next.target)) return;
          edit((m) => ({ ...m, links: m.links.map((l) => (l.id === id ? next : l)) }));
        },
        addNote: (position, text) => {
          const id = newId('n');
          edit((m) => ({ ...m, notes: [...(m.notes ?? []), { id, text, position, width: 220 }] }));
          set({ group: null, selection: { kind: 'note', id } });
          return id;
        },
        updateNote: (id, patch) =>
          edit((m) => ({ ...m, notes: (m.notes ?? []).map((n) => (n.id === id ? { ...n, ...patch } : n)) })),
        placeNote: (id, patch) =>
          set((s) => ({
            model: { ...s.model, notes: (s.model.notes ?? []).map((n) => (n.id === id ? { ...n, ...patch } : n)) },
          })),
        deleteNote: (id) => {
          const { model, past } = get();
          const note = model.notes?.find((n) => n.id === id);
          const prev = past.at(-1);
          // A text box added and left empty disappears as if it was never added: no undo step brings it back.
          if (note && !note.text && prev && !prev.notes?.some((n) => n.id === id)) {
            set({ model: { ...model, notes: (model.notes ?? []).filter((n) => n.id !== id) }, past: past.slice(0, -1), selection: null, group: null });
            return;
          }
          edit((m) => ({ ...m, notes: (m.notes ?? []).filter((n) => n.id !== id) }));
          set({ selection: null, group: null });
        },
        updateLink: (id, patch) =>
          edit((m) => ({ ...m, links: m.links.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),
        deleteLink: (id) => {
          edit((m) => ({ ...m, links: m.links.filter((l) => l.id !== id) }));
          set({ selection: null, group: null });
        },
        pasteCards: (cards, offset) => {
          const ids = new Map(cards.factors.map((f) => [f.id, newId('f')]));
          const move = (p: { x: number; y: number }) => ({ x: p.x + offset.x, y: p.y + offset.y });
          const factors = cards.factors.map((f) => ({ ...f, id: ids.get(f.id)!, position: move(f.position) }));
          const notes = cards.notes.map((n) => ({ ...n, id: newId('n'), position: move(n.position) }));
          const links = cards.links.flatMap((l) => {
            const source = ids.get(l.source);
            const target = ids.get(l.target);
            return source && target ? [{ ...l, id: newId('l'), source, target }] : [];
          });
          if (factors.length === 0 && notes.length === 0) return;
          edit((m) => ({
            ...m,
            factors: [...m.factors, ...factors],
            links: [...m.links, ...links],
            notes: [...(m.notes ?? []), ...notes],
          }));
          // Several cards stay selected together, so they can be moved as one right after pasting.
          get().selectGroup(factors.map((f) => f.id), notes.map((n) => n.id));
        },
        addForce: (force = {}) => {
          const id = newId('d');
          const next: DrivingForce = { name: '', category: 'social', kind: 'uncertainty', impact: 3, ...force, id };
          if (next.tint === 'none') delete next.tint;
          edit((m) => ({ ...m, forces: [...(m.forces ?? []), next] }));
          return id;
        },
        updateForce: (id, { tint, ...patch }) =>
          edit((m) => {
            const force = (m.forces ?? []).find((f) => f.id === id);
            if (!force) return m;
            // A placed force has no colour of its own (B-143): its colour is its variable's tint.
            const variable = tint !== undefined && force.factorId ? m.factors.find((x) => x.id === force.factorId) : undefined;
            const next: DrivingForce = { ...force, ...patch, id, factorId: force.factorId };
            if (tint !== undefined && !variable) {
              delete next.tint;
              if (tint !== 'none') next.tint = tint;
            }
            return {
              ...m,
              factors: variable && tint ? m.factors.map((x) => (x.id === variable.id ? { ...x, tint } : x)) : m.factors,
              forces: (m.forces ?? []).map((f) => (f.id === id ? next : f)),
            };
          }),
        deleteForce: (id) =>
          edit((m) => {
            const forces = (m.forces ?? []).filter((f) => f.id !== id);
            const { forces: _old, ...rest } = m;
            return forces.length ? { ...rest, forces } : rest;
          }),
        placeForce: (id) => {
          const { model } = get();
          const force = model.forces?.find((f) => f.id === id);
          if (!force) return null;
          const placed = force.factorId && model.factors.find((f) => f.id === force.factorId);
          if (placed) {
            if (get().step !== 'map') get().setStep('map');
            set({ group: null, selection: { kind: 'factor', id: placed.id } });
            return { factorId: placed.id, created: false };
          }
          const label = force.name.trim() || translate(useLocale.getState().locale, 'forces.unnamed');
          const same = model.factors.find((f) => sameName(f.label, label));
          const factorId = same?.id ?? newId('f');
          // The force's own colour goes to its variable and leaves the force (B-143); a variable of the same name takes
          // it too when the force has one.
          const tint = force.tint ?? 'none';
          edit((m) => ({
            ...m,
            factors: same
              ? m.factors.map((x) => (x.id === factorId && force.tint ? { ...x, tint } : x))
              : [...m.factors, { id: factorId, label, role: 'external', tint, initial: 50, inertia: 2, position: freeSpot(m), pinnedToChart: true }],
            forces: (m.forces ?? []).map((f) => {
              if (f.id !== id) return f;
              const { tint: _own, ...rest } = f;
              return { ...rest, factorId };
            }),
          }));
          // Driving forces have a step of their own (B-126), so placing one shows its variable on the map.
          if (get().step !== 'map') get().setStep('map');
          set({ group: null, selection: { kind: 'factor', id: factorId } });
          return { factorId, created: !same };
        },
        patchModel: (patch) => edit((m) => ({ ...m, ...patch })),
        setLoopLabel: (key, label) =>
          edit((m) => {
            const loopLabels = { ...m.loopLabels };
            if (label.trim()) loopLabels[key] = label.trim();
            else delete loopLabels[key];
            return { ...m, loopLabels };
          }),
        undo: () => {
          const { past, model, future } = get();
          const prev = past.at(-1);
          if (!prev) return;
          set({ model: prev, past: past.slice(0, -1), future: [model, ...future], selection: null, group: null });
        },
        redo: () => {
          const { past, model, future } = get();
          const next = future[0];
          if (!next) return;
          set({ model: next, past: [...past, model], future: future.slice(1), selection: null, group: null });
        },
      };
    },
    {
      name: 'fts-studio',
      partialize: (s) => ({ model: s.model, docId: s.docId }),
      // Work saved by an earlier version is brought to the current schema as it is read back.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<StudioState>;
        const model = p.model ? normalizeModel(p.model) : null;
        return { ...current, ...(model ? { model } : {}), ...(typeof p.docId === 'string' ? { docId: p.docId } : {}) };
      },
      // The edition decides whether work outlives the browser tab (see `Edition.persistLocally`). The store can
      // be created by an import before `mount()` sets the edition, so the choice is made on every read and write,
      // and saved work is only loaded when `mount()` calls `rehydrate()`.
      storage: createJSONStorage(() => editionStorage),
      skipHydration: true,
    },
  ),
);

// The back button, or a typed address. A hash setStep or setScreen just wrote changes nothing here, so a selection
// made right after switching (placing a driving force selects its variable on the map) survives the event.
window.addEventListener('hashchange', () => {
  const now = useStudio.getState();
  const screen = screenFromHash();
  if (screen) return screen !== now.screen && useStudio.setState({ screen, selection: null, group: null });
  const step = stepFromHash();
  if (step && (step !== now.step || now.screen)) useStudio.setState({ step, screen: null, selection: null, group: null });
});
