import { LOCALE_NAMES, LOCALES, useLocale, useT } from '../i18n';
import { Segmented, SegmentedOption } from './Segmented';

/** NL, EN, FR beside the theme switch. The interface follows it; model content keeps its own language. */
export function LanguageSwitch() {
  const { t } = useT();
  const { locale, setLocale } = useLocale();
  return (
    <Segmented label={t('shell.language.label')}>
      {LOCALES.map((value) => (
        <SegmentedOption
          key={value}
          lang={value}
          pressed={locale === value}
          title={LOCALE_NAMES[value]}
          onClick={() => setLocale(value)}
        >
          {value.toUpperCase()}
        </SegmentedOption>
      ))}
    </Segmented>
  );
}
