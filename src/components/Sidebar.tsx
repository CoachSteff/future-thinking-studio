import { getEdition } from '../edition';
import { type MessageKey, useT } from '../i18n';
import { CURRENT_PHASE, STEPS, stepHint, stepLabel } from '../lib/steps';
import { useStudio } from '../store/useStudio';

/** The path through the method. Below md the labels fold away and only the icons remain. */
export function Sidebar() {
  const { t } = useT();
  const step = useStudio((s) => s.step);
  const setStep = useStudio((s) => s.setStep);
  const screen = useStudio((s) => s.screen);
  const setScreen = useStudio((s) => s.setScreen);
  const screens = getEdition().screens ?? [];
  const item = (active: boolean) =>
    [
      'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors',
      active ? 'bg-card font-medium text-fg shadow-sm' : 'text-fg-soft hover:bg-card/60 hover:text-fg',
    ].join(' ');

  const renderStep = (s: (typeof STEPS)[number], last = false) => {
    const Icon = s.icon;
    const active = !screen && s.id === step;
    const later = s.phase > CURRENT_PHASE;
    return (
      <li key={s.id} className={last ? 'mt-auto' : undefined}>
        <button
          type="button"
          aria-current={active ? 'page' : undefined}
          title={t(stepHint(s.id))}
          onClick={() => setStep(s.id)}
          className={item(active)}
        >
          <Icon className={`size-4 shrink-0 ${active ? 'text-brand' : ''}`} aria-hidden />
          <span className="hidden flex-1 md:inline">{t(stepLabel(s.id))}</span>
          {s.n !== undefined && (
            <span
              className={`hidden text-[11px] tabular md:inline ${later ? 'text-fg-faint/70' : 'text-fg-faint'}`}
              aria-label={t('shell.nav.step', { n: s.n })}
            >
              {s.n}
            </span>
          )}
        </button>
      </li>
    );
  };

  return (
    <nav
      aria-label={t('shell.nav.label')}
      className="flex w-[var(--sidebar-width-compact)] shrink-0 flex-col border-r border-line bg-canvas-alt md:w-[var(--sidebar-width)]"
    >
      <div className="flex h-[var(--topbar-height)] items-center gap-2.5 px-3.5 md:px-4">
        <img src="./favicon.svg" alt="" className="size-7 shrink-0" />
        <div className="hidden leading-tight md:block">
          <div className="font-serif text-[15px] font-semibold tracking-tight">{t('shell.brand.top')}</div>
          <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-fg-faint">{t('shell.brand.bottom')}</div>
        </div>
      </div>
      <ul className="m-0 flex flex-1 list-none flex-col gap-0.5 p-2">
        {STEPS.filter((s) => s.n !== undefined).map((s) => renderStep(s))}
        {screens.length > 0 && (
          <li className="mt-auto border-t border-line pt-1.5">
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {screens.map((x) => {
                const Icon = x.icon;
                const active = screen === x.id;
                return (
                  <li key={x.id}>
                    <button
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setScreen(x.id)}
                      className={item(active)}
                    >
                      <Icon className={`size-4 shrink-0 ${active ? 'text-brand' : ''}`} aria-hidden />
                      <span className="hidden flex-1 md:inline">{t(x.label as MessageKey)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        )}
        {STEPS.filter((s) => s.n === undefined).map((s) => renderStep(s, screens.length === 0))}
      </ul>
    </nav>
  );
}
