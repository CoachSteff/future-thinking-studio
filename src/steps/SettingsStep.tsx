import { ExternalLink } from 'lucide-react';
import { type ComponentType, type ReactNode, useId, useState } from 'react';
import logoUrl from '../assets/coachsteff.svg';
import pkg from '../../package.json?raw';
import { Segmented, SegmentedOption } from '../components/Segmented';
import { ThemeSwitch } from '../components/ThemeSwitch';
import { getEdition, useCanStyleExports } from '../edition';
import { type Locale, LOCALE_NAMES, LOCALES, type MessageKey, useLocale, useT } from '../i18n';
import { COPYRIGHT } from '../lib/exportImage';
import { polaritySymbol, type TextSize, usePreferences } from '../lib/preferences';

const VERSION: string = JSON.parse(pkg).version;
const REPO = 'https://github.com/CoachSteff/future-thinking-studio';
const REMEMBER = 'fts-settings-section';

interface Section {
  id: string;
  group: string;
  label: string;
  description: string;
  render: ComponentType;
}

/**
 * One setting: its title and description on the left, its control on the right, both from the top. The rows of
 * a card share its two columns, so every control on a section starts at the same edge, however long a
 * description runs. Where the section is narrower than 28rem the control goes under its text. `htmlFor` makes the title a field's label.
 */
function Row({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div data-settings-row className="col-span-full grid grid-cols-subgrid items-start gap-y-3 border-b border-line py-4 last:border-b-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm font-semibold">
            {label}
          </label>
        ) : (
          <span className="text-sm font-semibold">{label}</span>
        )}
        {hint && <span className="text-sm text-fg-soft">{hint}</span>}
      </div>
      <div data-settings-control className="flex justify-self-start">
        {children}
      </div>
    </div>
  );
}

const Card = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-1 gap-x-6 rounded-[var(--radius-lg)] border border-line bg-card px-4 @md:grid-cols-[minmax(0,1fr)_auto]">
    {children}
  </div>
);

/** Off on the left, On on the right, as in every two-way choice in Settings. */
function OnOff({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const { t } = useT();
  return (
    <Segmented label={label}>
      {[false, true].map((v) => (
        <SegmentedOption key={String(v)} pressed={value === v} title={t(v ? 'settings.on' : 'settings.off')} onClick={() => onChange(v)}>
          {t(v ? 'settings.on' : 'settings.off')}
        </SegmentedOption>
      ))}
    </Segmented>
  );
}

function Appearance() {
  const { t } = useT();
  const { cardShadows, setCardShadows, textSize, setTextSize } = usePreferences();
  return (
    <Card>
      <Row label={t('shell.theme.label')} hint={t('settings.theme.hint')}>
        <ThemeSwitch />
      </Row>
      <Row label={t('settings.cardShadows')} hint={t('settings.cardShadows.hint')}>
        <OnOff value={cardShadows} onChange={setCardShadows} label={t('settings.cardShadows')} />
      </Row>
      <Row label={t('settings.textSize')} hint={t('settings.textSize.hint')}>
        <Segmented label={t('settings.textSize')}>
          {(['small', 'default', 'large'] as TextSize[]).map((value) => (
            <SegmentedOption key={value} pressed={textSize === value} title={t(`settings.textSize.${value}`)} onClick={() => setTextSize(value)}>
              {t(`settings.textSize.${value}`)}
            </SegmentedOption>
          ))}
        </Segmented>
      </Row>
    </Card>
  );
}

function Language() {
  const { t } = useT();
  const { locale, setLocale } = useLocale();
  const id = useId();
  return (
    <Card>
      <Row label={t('shell.language.label')} hint={t('settings.language.hint')} htmlFor={id}>
        {/* Each language in its own name; the top bar keeps its NL / EN / FR switch. */}
        <select
          id={id}
          value={locale}
          onChange={(e) => setLocale(e.currentTarget.value as Locale)}
          className="rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1.5 text-sm text-fg"
        >
          {LOCALES.map((value) => (
            <option key={value} value={value} lang={value}>
              {LOCALE_NAMES[value]}
            </option>
          ))}
        </select>
      </Row>
    </Card>
  );
}

function Diagram() {
  const { t } = useT();
  const { polarityNotation, setPolarityNotation } = usePreferences();
  return (
    <Card>
      <Row label={t('settings.polarity')} hint={t(`settings.polarity.${polarityNotation}Hint`)}>
        <Segmented label={t('settings.polarity')}>
          {(['sd', 'senge'] as const).map((value) => (
            <SegmentedOption
              key={value}
              pressed={polarityNotation === value}
              title={t(`settings.polarity.${value}Hint`)}
              onClick={() => setPolarityNotation(value)}
            >
              {polaritySymbol(1, value)} / {polaritySymbol(-1, value)}
            </SegmentedOption>
          ))}
        </Segmented>
      </Row>
    </Card>
  );
}

function Charts() {
  const { t } = useT();
  const { chartRange, setChartRange } = usePreferences();
  return (
    <Card>
      <Row label={t('settings.chart')} hint={t(`run.chart.${chartRange}Hint`)}>
        <Segmented label={t('run.chart.range')}>
          {(['auto', 'fit', 'full'] as const).map((value) => (
            <SegmentedOption key={value} pressed={chartRange === value} title={t(`run.chart.${value}Hint`)} onClick={() => setChartRange(value)}>
              {t(`run.chart.${value}`)}
            </SegmentedOption>
          ))}
        </Segmented>
      </Row>
    </Card>
  );
}

function Exports() {
  const { t } = useT();
  const { exportStyle, setExportStyle } = usePreferences();
  return (
    <Card>
      <Row label={t('settings.export.theme')} hint={t('settings.export.themeHint')}>
        <Segmented label={t('settings.export.theme')}>
          {(['light', 'dark'] as const).map((value) => (
            <SegmentedOption key={value} pressed={exportStyle.theme === value} title={t(`shell.theme.${value}`)} onClick={() => setExportStyle({ theme: value })}>
              {t(`shell.theme.${value}`)}
            </SegmentedOption>
          ))}
        </Segmented>
      </Row>
      <Row label={t('settings.export.shadows')} hint={t('settings.export.shadowsHint')}>
        <OnOff value={exportStyle.shadows} onChange={(shadows) => setExportStyle({ shadows })} label={t('settings.export.shadows')} />
      </Row>
      <Row label={t('settings.export.copyright')} hint={t('settings.export.copyrightHint', { notice: COPYRIGHT })}>
        <OnOff value={exportStyle.copyright} onChange={(copyright) => setExportStyle({ copyright })} label={t('settings.export.copyright')} />
      </Row>
    </Card>
  );
}

const link = 'inline-flex items-center gap-1 text-brand-strong underline-offset-2 hover:underline';

function About() {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4 rounded-[var(--radius-lg)] border border-line bg-card p-4">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-12 shrink-0" />
        <div className="min-w-0">
          <div className="font-serif text-xl font-semibold tracking-tight">Future Thinking Studio</div>
          <div className="text-sm text-fg-soft">{t('settings.about.version', { version: VERSION })}</div>
        </div>
      </div>
      <Card>
        <Row label={t('settings.about.code')} hint={t('settings.about.codeHint')}>
          <a className={link} href={`${REPO}/blob/main/LICENSE`} target="_blank" rel="noopener">
            AGPL-3.0-or-later <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </Row>
        <Row label={t('settings.about.content')} hint={t('settings.about.contentHint')}>
          <a className={link} href={`${REPO}/blob/main/LICENSE-CONTENT.md`} target="_blank" rel="noopener">
            CC BY-SA 4.0 <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </Row>
        <Row label={t('settings.about.source')} hint={t('settings.about.sourceHint')}>
          <a className={link} href={REPO} target="_blank" rel="noopener">
            GitHub <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </Row>
      </Card>
      <div className="flex flex-col items-start gap-4 rounded-[var(--radius-lg)] border border-line bg-card p-5">
        <span
          role="img"
          aria-label="CoachSteff"
          className="block aspect-[1600/761] w-36 shrink-0 bg-fg"
          style={{
            WebkitMaskImage: `url(${logoUrl})`,
            maskImage: `url(${logoUrl})`,
            WebkitMaskSize: 'contain',
            maskSize: 'contain',
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
          }}
        />
        <div className="flex min-w-0 flex-col items-start gap-2">
          <h3 className="m-0 font-serif text-lg font-semibold tracking-tight">{t('settings.about.maker')}</h3>
          <p className="m-0 text-sm text-fg-soft">{t('settings.about.makerText')}</p>
          <a
            href="https://coachsteff.live"
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-3 py-1.5 text-sm text-fg no-underline hover:border-line-strong"
          >
            <ExternalLink className="size-3.5" aria-hidden />
            {t('settings.about.visit')}
          </a>
        </div>
      </div>
    </div>
  );
}

/**
 * The settings panel: a list of sections on the left, grouped under headings, each with a one-line description;
 * the chosen section on the right (below it on a narrower screen). The studio's own sections come first, then
 * any the edition adds, then About.
 */
export function SettingsStep() {
  const { t } = useT();
  const canStyle = useCanStyleExports();
  const sections: Section[] = [
    { id: 'appearance', group: 'settings.group.general', label: 'settings.appearance', description: 'settings.appearance.about', render: Appearance },
    { id: 'language', group: 'settings.group.general', label: 'shell.language.label', description: 'settings.language.about', render: Language },
    { id: 'diagram', group: 'settings.group.modelling', label: 'settings.diagram', description: 'settings.diagram.about', render: Diagram },
    { id: 'charts', group: 'settings.group.modelling', label: 'settings.chart', description: 'settings.chart.about', render: Charts },
    ...(canStyle
      ? [{ id: 'export', group: 'settings.group.modelling', label: 'settings.export', description: 'settings.export.about', render: Exports }]
      : []),
    ...(getEdition().settingsSections ?? []),
    { id: 'about', group: 'settings.group.info', label: 'settings.about', description: 'settings.about.about', render: About },
  ];
  const [chosen, setChosen] = useState(() => sessionStorage.getItem(REMEMBER) ?? 'appearance');
  const active = sections.find((s) => s.id === chosen) ?? sections[0];
  const groups = [...new Set(sections.map((s) => s.group))];
  const choose = (id: string) => {
    setChosen(id);
    sessionStorage.setItem(REMEMBER, id);
  };
  const Content = active.render;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 px-5 py-6 lg:flex-row lg:gap-8 lg:py-8">
      <nav aria-label={t('steps.settings.label')} className="flex shrink-0 flex-col gap-4 lg:w-64">
        {groups.map((group) => (
          <div key={group} className="flex flex-col gap-0.5">
            <h2 className="m-0 px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-fg-faint">{t(group as MessageKey)}</h2>
            {sections
              .filter((s) => s.group === group)
              .map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-current={s.id === active.id ? 'page' : undefined}
                  onClick={() => choose(s.id)}
                  className={[
                    'flex flex-col gap-0.5 rounded-[var(--radius-md)] border px-3 py-2 text-left',
                    s.id === active.id ? 'border-line bg-card' : 'border-transparent hover:bg-canvas-alt',
                  ].join(' ')}
                >
                  <span className="text-sm font-semibold text-fg">{t(s.label as MessageKey)}</span>
                  <span className="text-xs leading-snug text-fg-soft">{t(s.description as MessageKey)}</span>
                </button>
              ))}
          </div>
        ))}
      </nav>
      <section className="@container flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-serif text-2xl font-semibold tracking-tight">{t(active.label as MessageKey)}</h1>
          <p className="m-0 text-sm text-fg-soft">{t(active.description as MessageKey)}</p>
        </div>
        <Content />
      </section>
    </div>
  );
}
