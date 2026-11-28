import { useCallback, useMemo } from 'react';
import { type Formatter, formatterFor } from './format';
import { formatMessage, type Params } from './icu';
import { INTL_LOCALE, type Locale, useLocale } from './locale';
import { en, fr, type MessageKey, nl } from './messages';

export type { Formatter } from './format';
export type { Params } from './icu';
export { LOCALE_NAMES, LOCALES, type Locale, useLocale } from './locale';
export type { MessageKey } from './messages';

const CATALOGUES: Record<Locale, Record<MessageKey, string>> = { nl, en, fr };

export type Translate = (key: MessageKey, params?: Params) => string;

/** One message in one language; a key missing at run time falls back to NL, then to the key itself. */
export function translate(locale: Locale, key: MessageKey, params?: Params): string {
  const message = CATALOGUES[locale][key] ?? nl[key] ?? key;
  return formatMessage(message, params, INTL_LOCALE[locale]);
}

/** `t` for messages, `fmt` for numbers. Re-renders when the language changes. Model content never goes through it. */
export function useT(): { t: Translate; fmt: Formatter; locale: Locale } {
  const locale = useLocale((s) => s.locale);
  const tr = useCallback<Translate>((key, params) => translate(locale, key, params), [locale]);
  return useMemo(() => ({ t: tr, fmt: formatterFor(locale), locale }), [tr, locale]);
}
