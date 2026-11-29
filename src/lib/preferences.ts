import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * `auto` gives every line its own range, so variables in very different units are all readable; `fit` zooms one
 * shared axis in on the range the lines use; `full` shows one shared axis from zero to high and beyond.
 */
export type ChartRange = 'auto' | 'fit' | 'full'

interface PreferencesState {
  chartRange: ChartRange
  setChartRange: (chartRange: ChartRange) => void
}

/** Personal display preferences, kept in this browser. */
export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      chartRange: 'auto',
      setChartRange: (chartRange) => set({ chartRange }),
    }),
    { name: 'fts-preferences' },
  ),
)
