import { PanelLeft, Plus } from 'lucide-react';
import { useMemo } from 'react';
import logo from '../../public/favicon.svg';
import { getEdition, type RecentModel } from '../edition';
import { type MessageKey, useT } from '../i18n';
import { usePreferences } from '../lib/preferences';
import { STEPS, type StepDef, stepHint, stepLabel } from '../lib/steps';
import { useLibrary } from '../store/useLibrary';
import { useStudio } from '../store/useStudio';

const RECENT_LIMIT = 8;

const item = (active: boolean) =>
  [
    'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors',
    active ? 'bg-card font-medium text-fg shadow-sm' : 'text-fg-soft hover:bg-card/60 hover:text-fg',
  ].join(' ');

const Divider = () => <li role="separator" className="mx-2.5 my-1.5 border-t border-line" />;

/** The browser library's newest models; an edition with its own projects lists its own. */
function useLocalRecent(): RecentModel[] {
  const models = useLibrary((s) => s.models);
  const { t } = useT();
  return useMemo(
    () =>
      [...models]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, RECENT_LIMIT)
        .map((m) => ({ id: m.id, title: m.model.meta.title || t('frame.blank.untitled') })),
    [models, t],
  );
}

const openLocal = (id: string) => {
  const saved = useLibrary.getState().models.find((m) => m.id === id);
  if (saved) useStudio.getState().loadModel(saved.model, saved.id);
};

/**
 * New model, Projects, the steps on the open model, the recent models and Settings.
 * Below md the labels fold away and only the icons remain; the recent list then hides. On wider screens the
 * toggle beside the logo does the same, remembered in the browser, so the canvas gets the width. Folded, the logo
 * itself is the way back: it turns into the toggle under the pointer, as on coachsteff.live.
 */
export function Sidebar() {
  const { t } = useT();
  const step = useStudio((s) => s.step);
  const setStep = useStudio((s) => s.setStep);
  const screen = useStudio((s) => s.screen);
  const setScreen = useStudio((s) => s.setScreen);
  const newModel = useStudio((s) => s.newModel);
  const docId = useStudio((s) => s.docId);
  const collapsed = usePreferences((s) => s.sidebarCollapsed);
  const setCollapsed = usePreferences((s) => s.setSidebarCollapsed);
  // Label and block classes: hidden when collapsed, otherwise shown from md up.
  const label = collapsed ? 'hidden' : 'hidden flex-1 md:inline';
  const block = collapsed ? 'hidden' : 'hidden md:block';
  const edition = getEdition();
  const screens = edition.screens ?? [];
  const recent = (edition.projects?.useRecent ?? useLocalRecent)();
  const openRecent = (id: string) => {
    if (id !== docId) (edition.projects?.open ?? openLocal)(id);
    // From Projects or Settings a model opens on its diagram; on a model step you stay where you are.
    if (screen || !STEPS.find((s) => s.id === step)?.model) setStep('map');
  };

  const renderStep = (s: StepDef) => {
    const Icon = s.icon;
    const active = !screen && s.id === step;
    return (
      <li key={s.id}>
        <button
          type="button"
          aria-current={active ? 'page' : undefined}
          title={collapsed ? `${t(stepLabel(s.id))}: ${t(stepHint(s.id))}` : t(stepHint(s.id))}
          onClick={() => setStep(s.id)}
          className={item(active)}
        >
          <Icon className={`size-4 shrink-0 ${active ? 'text-brand' : ''}`} aria-hidden />
          <span className={label}>{t(stepLabel(s.id))}</span>
        </button>
      </li>
    );
  };

  return (
    <nav
      aria-label={t('shell.nav.label')}
      className={`flex w-[var(--sidebar-width-compact)] shrink-0 flex-col border-r border-line bg-canvas-alt ${collapsed ? '' : 'md:w-[var(--sidebar-width)]'}`}
    >
      <div className={`flex h-[var(--topbar-height)] items-center gap-2.5 px-3.5 ${collapsed ? '' : 'md:pl-4 md:pr-2.5'}`}>
        {collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-expanded={false}
            title={t('shell.sidebar.expand')}
            aria-label={t('shell.sidebar.expand')}
            className="group flex size-7 shrink-0 items-center justify-center rounded-md text-fg-soft hover:bg-card/60 hover:text-fg"
          >
            <img src={logo} alt="" className="size-7 md:group-hover:hidden md:group-focus-visible:hidden" />
            <PanelLeft className="hidden size-[1.125rem] md:group-hover:block md:group-focus-visible:block" aria-hidden />
          </button>
        ) : (
          <>
            <img src={logo} alt="" className="size-7 shrink-0" />
            <div className={`${block} min-w-0 flex-1 leading-tight`}>
              <div className="truncate whitespace-nowrap font-serif text-[0.9375rem] font-semibold tracking-tight">{t('shell.brand.top')}</div>
              <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-fg-faint">
                {t('shell.brand.bottom')}
                <span className="rounded-[4px] border border-brand/40 px-1 py-px font-sans text-[0.5625rem] font-bold leading-none tracking-[0.08em] text-brand">
                  BETA
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-expanded
              title={t('shell.sidebar.collapse')}
              aria-label={t('shell.sidebar.collapse')}
              className="hidden size-8 shrink-0 items-center justify-center rounded-md text-fg-faint hover:bg-card/60 hover:text-fg md:flex"
            >
              <PanelLeft className="size-[1.125rem]" aria-hidden />
            </button>
          </>
        )}
      </div>
      <ul className="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-2">
        <li>
          <button type="button" onClick={newModel} title={t('shell.new')} className={item(false)}>
            <Plus className="size-4 shrink-0 text-brand" aria-hidden />
            <span className={`${label} font-medium text-fg`}>{t('shell.new')}</span>
          </button>
        </li>
        <Divider />
        {renderStep(STEPS.find((s) => s.id === 'projects')!)}
        <Divider />
        {STEPS.filter((s) => s.model).map(renderStep)}
        {recent.length > 0 && (
          <li className={block}>
            <div role="separator" className="mx-2.5 my-1.5 border-t border-line" />
            <div className="px-2.5 pb-1 pt-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-fg-faint">
              {t('shell.recent')}
            </div>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {recent.map((r) => {
                const open = r.id === docId;
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => openRecent(r.id)}
                      title={r.title}
                      aria-current={open ? 'true' : undefined}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1 text-left text-sm text-fg-soft hover:bg-card/60 hover:text-fg"
                    >
                      <span className={`min-w-0 flex-1 truncate ${open ? 'font-medium text-fg' : ''}`}>{r.title}</span>
                      {open && (
                        <span className="size-2 shrink-0 rounded-full bg-brand" aria-label={t('shell.recent.active')} />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        )}
        <li className="mt-auto pt-1.5">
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
                    title={t(x.label as MessageKey)}
                    className={item(active)}
                  >
                    <Icon className={`size-4 shrink-0 ${active ? 'text-brand' : ''}`} aria-hidden />
                    <span className={label}>{t(x.label as MessageKey)}</span>
                  </button>
                </li>
              );
            })}
            {renderStep(STEPS.find((s) => s.id === 'settings')!)}
          </ul>
        </li>
      </ul>
    </nav>
  );
}
