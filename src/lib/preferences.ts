import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * `auto` gives every line its own range, so variables in very different units are all readable; `fit` zooms one
 * shared axis in on the range the lines use; `full` shows one shared axis from zero to high and beyond.
 */
export type ChartRange = 'auto' | 'fit' | 'full'

/** How a link's polarity is marked: `sd` is the system dynamics + and −, `senge` is Senge's s (same) and o (opposite). */
export type PolarityNotation = 'sd' | 'senge'

/** The mark on an arrow for this polarity in this notation. */
export function polaritySymbol(polarity: 1 | -1, notation: PolarityNotation): string {
  if (notation === 'senge') return polarity === 1 ? 's' : 'o'
  return polarity === 1 ? '+' : '−'
}

/** How an exported image looks. Only an edition that allows it (see `useCanStyleExports`) lets a person change it. */
export interface ExportStyle {
  theme: 'light' | 'dark'
  shadows: boolean
  /** The line "Future Thinking Studio © CoachSteff.live" in the picture and the rights in its metadata. */
  copyright: boolean
}

export const DEFAULT_EXPORT_STYLE: ExportStyle = { theme: 'light', shadows: false, copyright: true }

/** Interface text size; the canvas zooms with it so cards scale whole instead of clipping their text. */
export type TextSize = 'small' | 'default' | 'large'
export const TEXT_SCALE: Record<TextSize, number> = { small: 0.875, default: 1, large: 1.125 }

/** Puts the display preferences on <html>, where the stylesheet picks them up (see index.css). */
function applyDisplay(s: { cardShadows: boolean; textSize: TextSize }) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (s.cardShadows) root.dataset.cardShadows = 'on'
  else delete root.dataset.cardShadows
  if (s.textSize === 'default') delete root.dataset.textSize
  else root.dataset.textSize = s.textSize
}

interface PreferencesState {
  chartRange: ChartRange
  setChartRange: (chartRange: ChartRange) => void
  /** Simulations let every variable run past its limits. */
  noLimits: boolean
  setNoLimits: (noLimits: boolean) => void
  /** The chart shows the textbook curve of a recognised archetype (B-069). */
  expectedCurve: boolean
  setExpectedCurve: (expectedCurve: boolean) => void
  polarityNotation: PolarityNotation
  setPolarityNotation: (polarityNotation: PolarityNotation) => void
  exportStyle: ExportStyle
  setExportStyle: (patch: Partial<ExportStyle>) => void
  cardShadows: boolean
  setCardShadows: (cardShadows: boolean) => void
  textSize: TextSize
  setTextSize: (textSize: TextSize) => void
  sidebarCollapsed: boolean
  setSidebarCollapsed: (sidebarCollapsed: boolean) => void
  /**
   * Every step's side panel folded (see `SidePanel`): one setting for all tabs, so it stays folded from one to the
   * next. The name dates from when only the Map's inspector folded; it stays so saved preferences keep working.
   */
  inspectorCollapsed: boolean
  setInspectorCollapsed: (inspectorCollapsed: boolean) => void
}

/** Personal display preferences, kept in this browser. */
export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      chartRange: 'auto',
      setChartRange: (chartRange) => set({ chartRange }),
      noLimits: false,
      setNoLimits: (noLimits) => set({ noLimits }),
      expectedCurve: true,
      setExpectedCurve: (expectedCurve) => set({ expectedCurve }),
      polarityNotation: 'sd',
      setPolarityNotation: (polarityNotation) => set({ polarityNotation }),
      exportStyle: DEFAULT_EXPORT_STYLE,
      setExportStyle: (patch) => set((s) => ({ exportStyle: { ...s.exportStyle, ...patch } })),
      cardShadows: false,
      setCardShadows: (cardShadows) => set((s) => (applyDisplay({ ...s, cardShadows }), { cardShadows })),
      textSize: 'default',
      setTextSize: (textSize) => set((s) => (applyDisplay({ ...s, textSize }), { textSize })),
      sidebarCollapsed: false,
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      inspectorCollapsed: false,
      setInspectorCollapsed: (inspectorCollapsed) => set({ inspectorCollapsed }),
    }),
    { name: 'fts-preferences', onRehydrateStorage: () => (state) => state && applyDisplay(state) },
  ),
)
