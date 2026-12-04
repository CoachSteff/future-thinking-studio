/**
 * The public surface for editions built on top of the studio (see `Edition` and README "Editions"). Import
 * from here, never from deeper paths: anything else may change between versions.
 */
export {
  communityEdition,
  type Edition,
  type EditionProjects,
  type ExtraScreen,
  getEdition,
  type RecentModel,
  type SettingsSectionDef,
  type StarterFolder,
} from './edition';
export { mount } from './mount';
export type { CanvasNote, CausalLink, Factor, FactorData, ScenarioModel } from './engine/types';
export { isDataVariable, lacksSeries, MAX_SERIES_LABEL, MAX_SERIES_POINTS, normalizeSeries, seriesAt, withoutSeries } from './engine/series';
export { normalizeModel } from './engine/model';
export { engineFor } from './engine/engine';
export { MiniMap } from './components/MiniMap';
export { Markdown } from './lib/markdown';
export { type Locale, LOCALES, type MessageKey, translate, useLocale, useT } from './i18n';
export { type ChartRange, usePreferences } from './lib/preferences';
export { decodeModel, downloadModel, encodeModel, modelFileText, readModelFile, shareUrl } from './lib/share';
export { useStudio } from './store/useStudio';
export { MODEL_RULES, STUDIO_GUIDE } from './lib/modelRules';
export { actionCatalogue, assistantReference } from './lib/assistantReference';
export { GUIDE_URL } from './lib/guide';
export { currentView, type StudioView } from './lib/view';
export {
  ActionError,
  type ActionSchema,
  actionDeclarations,
  describeModel,
  runAction,
  type StudioAction,
  studioActions,
} from './lib/actions';
export { formulaName, renameInFormula } from './engine/formula';
