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

interface PreferencesState {
  chartRange: ChartRange
  setChartRange: (chartRange: ChartRange) => void
  polarityNotation: PolarityNotation
  setPolarityNotation: (polarityNotation: PolarityNotation) => void
}

/** Personal display preferences, kept in this browser. */
export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      chartRange: 'auto',
      setChartRange: (chartRange) => set({ chartRange }),
      polarityNotation: 'sd',
      setPolarityNotation: (polarityNotation) => set({ polarityNotation }),
    }),
    { name: 'fts-preferences' },
  ),
)
