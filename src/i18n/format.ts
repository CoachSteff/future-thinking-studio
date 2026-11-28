import { INTL_LOCALE, type Locale, useLocale } from './locale'

/**
 * The one place the interface formats numbers and dates. Everything follows the chosen language (nl-BE, en-GB,
 * fr-BE); call sites never name a locale. Times default to Brussels.
 */
export const TZ = 'Europe/Brussels'

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat | Intl.RelativeTimeFormat>()

function cached<T extends Intl.NumberFormat | Intl.DateTimeFormat | Intl.RelativeTimeFormat>(
  kind: string,
  locale: string,
  options: object,
  make: () => T,
): T {
  const key = `${kind}|${locale}|${JSON.stringify(options)}`
  let f = cache.get(key) as T | undefined
  if (!f) {
    f = make()
    cache.set(key, f)
  }
  return f
}

const toDate = (v: Date | string | number) => (v instanceof Date ? v : new Date(v))

export interface Formatter {
  locale: Locale
  /** The Intl tag, for the rare call that needs it directly. */
  intl: string
  number: (n: number, options?: Intl.NumberFormatOptions) => string
  /** 0.25 → "25%" (nl, en) or "25 %" (fr). */
  percent: (ratio: number, options?: Intl.NumberFormatOptions) => string
  /** A date or time with explicit Intl options; `timeZone` defaults to Brussels. */
  date: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string
  /** "14:05": 24 h in every language. */
  time: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string
  /** "26 nov. 2026, 14:05": date and time. */
  dateTime: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string
  /** "3 days ago", "in 2 hours". */
  relative: (value: number, unit: Intl.RelativeTimeFormatUnit) => string
}

export function formatterFor(locale: Locale): Formatter {
  const intl = INTL_LOCALE[locale]
  const date = (value: Date | string | number, options: Intl.DateTimeFormatOptions = {}) => {
    const o = { timeZone: TZ, ...options }
    return cached('d', intl, o, () => new Intl.DateTimeFormat(intl, o)).format(toDate(value))
  }
  return {
    locale,
    intl,
    number: (n, options = {}) => cached('n', intl, options, () => new Intl.NumberFormat(intl, options)).format(n),
    percent: (ratio, options = {}) => {
      const o: Intl.NumberFormatOptions = { style: 'percent', maximumFractionDigits: 0, ...options }
      return cached('n', intl, o, () => new Intl.NumberFormat(intl, o)).format(ratio)
    },
    date,
    time: (value, options = {}) => date(value, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...options }),
    dateTime: (value, options = {}) =>
      date(value, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        ...options,
      }),
    relative: (value, unit) =>
      cached('r', intl, {}, () => new Intl.RelativeTimeFormat(intl, { numeric: 'auto' })).format(value, unit),
  }
}

/** The formatter for the current language, outside React (lib helpers called while rendering). */
export const fmt = (): Formatter => formatterFor(useLocale.getState().locale)
