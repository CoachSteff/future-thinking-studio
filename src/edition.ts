import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import type { Factor, ScenarioModel } from './engine/types';
import type { Locale } from './i18n/locale';
import type { StudioAction } from './lib/actions';

/**
 * An edition decides what the studio adds around the method. The community edition (this repository) adds
 * nothing and keeps work in the browser; another edition, such as a hosted one with accounts, passes its own
 * object to `mount()`. Every field is optional and does nothing when absent, so the method itself never
 * depends on an edition.
 */
export interface Edition {
  /** A short name, for logs and tests. */
  id: string;
  /**
   * Keep the current model in the browser between visits (localStorage). When false it lives only as long as
   * the browser tab (sessionStorage): a refresh keeps it, closing the window ends it.
   */
  persistLocally?: boolean;
  /** Extra controls at the far right of the top bar, after the language and theme switches: an account button. */
  TopbarExtra?: ComponentType;
  /** Extra items at the top of the model menu (save to a library, open from one). Call `close` after acting. */
  ModelMenuItems?: ComponentType<{ close: () => void }>;
  /**
   * A panel at the right edge of every step (not while presenting full screen): an assistant, say. It can ask
   * `currentView()` what the member is looking at.
   */
  Aside?: ComponentType;
  /** Extra folders of models in the starter gallery (Projects screen), shown after the built-in starters. */
  starterFolders?: StarterFolder[];
  /**
   * The edition's own place for saved models, in place of the browser library: its panel at the top of the
   * Projects screen, and its most recent models for the sidebar. Open a model with
   * `useStudio.getState().loadModel(model, id)` so the sidebar can mark it as the open one.
   */
  projects?: EditionProjects;
  /**
   * A React hook: true when this person may style exported images (light or dark, shadows, the copyright
   * line). Without it, exports are light, without shadows and carry the copyright line.
   */
  useExportStyling?: () => boolean;
  /**
   * Extra sections in the settings panel (an account, say), listed after the studio's own and before About.
   * Sections that share a `group` key appear under one heading.
   */
  settingsSections?: SettingsSectionDef[];
  /**
   * Extra actions for an assistant, beside the studio's own (see `studioActions()` in `lib/actions.ts`): the
   * edition's library, say. Each one does what a person can do in the edition's own interface.
   */
  actions?: StudioAction[];
  /**
   * A section in the selected variable's panel, after "Show in chart": an upload that turns the variable into a data
   * variable (B-048), say. It sets `factor.data` with `useStudio.getState().updateFactor`; the studio runs, draws and
   * strips the series from share links and exported files itself.
   */
  FactorData?: ComponentType<{ factor: Factor }>;
  /** Extra screens in the sidebar, below the method steps. */
  screens?: ExtraScreen[];
  /** Extra interface text, per language, for the edition's own keys. NL is the fallback. */
  messages?: Partial<Record<Locale, Record<string, string>>>;
}

export interface StarterFolder {
  id: string;
  /** Keys in the edition's `messages`. */
  label: string;
  description: string;
  /** The folder's models in the interface language; picking one opens it on the canvas like any starter. */
  models: (locale: Locale) => ScenarioModel[];
}

export interface RecentModel {
  id: string;
  title: string;
  folderId?: string | null;
  pinned?: boolean;
}

/** What the "…" menu beside a model in the sidebar can do: pin, rename, move to a folder and delete. */
export interface ModelActions {
  /** A React hook: the pinned models, shown above Recent. */
  usePinned: () => RecentModel[];
  /** A React hook: the folders a model can move to. */
  useFolders: () => { id: string; name: string }[];
  setPinned: (id: string, pinned: boolean) => void;
  /** Returns false when the name stays as it was. */
  rename: (id: string, entry: string) => boolean;
  moveTo: (id: string, folderId: string | null) => void;
  /** Called after the person confirmed. */
  remove: (id: string) => void;
}

export interface EditionProjects {
  Panel: ComponentType;
  /** A React hook: the most recent models first. */
  useRecent: () => RecentModel[];
  open: (id: string) => void;
  /** Without these the sidebar shows its models without the "…" menu: the studio cannot act on the edition's own. */
  actions?: ModelActions;
}

export interface SettingsSectionDef {
  /** Lower-case letters, digits and dashes. */
  id: string;
  /** Keys in the edition's `messages`: the heading it sits under, its name and a one-line description. */
  group: string;
  label: string;
  description: string;
  render: ComponentType;
}

export interface ExtraScreen {
  /** Lower-case letters, digits and dashes; it appears in the address as #/x-<id>. */
  id: string;
  icon: LucideIcon;
  /** A key in the edition's `messages`. */
  label: string;
  render: ComponentType;
}

export const communityEdition: Edition = { id: 'community', persistLocally: true, screens: [] };

let current: Edition = communityEdition;

/** The edition the app was mounted with; the community edition until `setEdition` is called. */
export const getEdition = (): Edition => current;

/** Whether the export settings apply; the edition is fixed after mounting, so the hook order never changes. */
export const useCanStyleExports = (): boolean => getEdition().useExportStyling?.() ?? false;

/** Called once by `mount()`, before the stores load. Fields left out keep the community defaults. */
export function setEdition(edition: Edition) {
  current = { ...communityEdition, ...edition };
}
