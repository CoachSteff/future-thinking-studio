import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ThemeChoice = 'system' | 'light' | 'dark'

interface ThemeState {
  theme: ThemeChoice
  setTheme: (theme: ThemeChoice) => void
}

/** `system` removes data-theme so the tokens' light-dark() follows macOS. */
export function applyTheme(theme: ThemeChoice) {
  const root = document.documentElement
  if (theme === 'system') delete root.dataset.theme
  else root.dataset.theme = theme
}

export const useTheme = create<ThemeState>()(
  persist(
    (set) => ({
      theme: 'system',
      setTheme: (theme) => {
        applyTheme(theme)
        set({ theme })
      },
    }),
    { name: 'fts-theme', onRehydrateStorage: () => (state) => state && applyTheme(state.theme) },
  ),
)
