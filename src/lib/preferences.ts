import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** `fit` zooms the chart's vertical axis in on the range the lines actually use; `full` always shows low to high. */
export type ChartRange = 'fit' | 'full'

interface PreferencesState {
  chartRange: ChartRange
  setChartRange: (chartRange: ChartRange) => void
}

/** Personal display preferences, kept in this browser. */
export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      chartRange: 'fit',
      setChartRange: (chartRange) => set({ chartRange }),
    }),
    { name: 'fts-preferences' },
  ),
)
