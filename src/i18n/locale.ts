import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** The interface languages. NL is the source of the catalogue; a first visit opens in English. */
export const LOCALES = ['nl', 'en', 'fr'] as const
export type Locale = (typeof LOCALES)[number]

/** The BCP 47 tag behind each language, for Intl: Belgian Dutch, British English, Belgian French. */
export const INTL_LOCALE: Record<Locale, string> = { nl: 'nl-BE', en: 'en-GB', fr: 'fr-BE' }

/** Each language in its own name, for the switch and the command palette. */
export const LOCALE_NAMES: Record<Locale, string> = { nl: 'Nederlands', en: 'English', fr: 'Français' }

interface LocaleState {
  locale: Locale
  setLocale: (locale: Locale) => void
}

/** `<html lang>` follows the choice, so screen readers and hyphenation use the right language. */
export function applyLocale(locale: Locale) {
  document.documentElement.lang = locale
}

export const useLocale = create<LocaleState>()(
  persist(
    (set) => ({
      locale: 'en',
      setLocale: (locale) => {
        applyLocale(locale)
        set({ locale })
      },
    }),
    {
      name: 'fts-locale',
      onRehydrateStorage: () => (state) => {
        if (state && !(LOCALES as readonly string[]).includes(state.locale)) state.locale = 'en'
        if (state) applyLocale(state.locale)
      },
    },
  ),
)
