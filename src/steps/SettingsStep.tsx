import type { ReactNode } from 'react';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { Segmented, SegmentedOption } from '../components/Segmented';
import { ThemeSwitch } from '../components/ThemeSwitch';
import { getEdition } from '../edition';
import { useT } from '../i18n';
import { usePreferences } from '../lib/preferences';

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4 last:border-b-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-semibold">{label}</span>
        {hint && <span className="text-sm text-fg-soft">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** The studio's own settings, kept in this browser, then whatever the edition adds (an account, say). */
export function SettingsStep() {
  const { t } = useT();
  const { chartRange, setChartRange } = usePreferences();
  const Extra = getEdition().SettingsSection;
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-6 lg:py-8">
      <section className="rounded-[var(--radius-lg)] border border-line bg-card px-4">
        <Row label={t('shell.language.label')}>
          <LanguageSwitch />
        </Row>
        <Row label={t('shell.theme.label')}>
          <ThemeSwitch />
        </Row>
        <Row label={t('settings.chart')} hint={t(chartRange === 'fit' ? 'run.chart.fitHint' : 'run.chart.fullHint')}>
          <Segmented label={t('run.chart.range')}>
            {(['fit', 'full'] as const).map((value) => (
              <SegmentedOption
                key={value}
                pressed={chartRange === value}
                title={t(value === 'fit' ? 'run.chart.fitHint' : 'run.chart.fullHint')}
                onClick={() => setChartRange(value)}
              >
                {t(value === 'fit' ? 'run.chart.fit' : 'run.chart.full')}
              </SegmentedOption>
            ))}
          </Segmented>
        </Row>
      </section>
      {Extra && <Extra />}
    </div>
  );
}
