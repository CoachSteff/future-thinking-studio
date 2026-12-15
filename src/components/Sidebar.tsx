import { ArrowRight, ArrowUpRight, BookOpen, Check, ChevronRight, Ellipsis, Folder, PanelLeft, Pin, PinOff, Plus, TextCursorInput, Trash2 } from 'lucide-react';
import { type KeyboardEvent as ReactKeyboardEvent, type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import logo from '../../public/favicon.svg';
import { getEdition, type ModelActions, type RecentModel } from '../edition';
import { type MessageKey, useT } from '../i18n';
import { GUIDE_URL } from '../lib/guide';
import { usePreferences } from '../lib/preferences';
import { STEPS, type StepDef, stepHint, stepLabel } from '../lib/steps';
import { deleteModel, pinnedModels, recentModels, renameModel, useLibrary } from '../store/useLibrary';
import { useStudio } from '../store/useStudio';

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
  return useMemo(() => recentModels(models, t('frame.blank.untitled')), [models, t]);
}

function useLocalPinned(): RecentModel[] {
  const models = useLibrary((s) => s.models);
  const { t } = useT();
  return useMemo(() => pinnedModels(models, t('frame.blank.untitled')), [models, t]);
}

/** The "…" menu's actions on the browser library. */
const localActions: ModelActions = {
  usePinned: useLocalPinned,
  useFolders: () => useLibrary((s) => s.folders),
  setPinned: (id, pinned) => useLibrary.getState().setPinned(id, pinned),
  rename: renameModel,
  moveTo: (id, folderId) => useLibrary.getState().moveTo(id, folderId),
  remove: deleteModel,
};

const noPinned = (): RecentModel[] => [];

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
  // An edition with its own projects owns those models; the menu shows only when it supplies the same actions.
  const actions = edition.projects ? edition.projects.actions : localActions;
  const pinned = (actions?.usePinned ?? noPinned)();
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
      <ul className="rail-scroll m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-2">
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
        {[
          { key: 'pinned', heading: t('shell.pinned'), list: pinned },
          { key: 'recent', heading: t('shell.recent'), list: recent },
        ].map(
          (section) =>
            section.list.length > 0 && (
              <li key={section.key} className={block}>
                <div role="separator" className="mx-2.5 my-1.5 border-t border-line" />
                <div className="px-2.5 pb-1 pt-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-fg-faint">
                  {section.heading}
                </div>
                <ul aria-label={section.heading} className="m-0 flex list-none flex-col gap-0.5 p-0">
                  {section.list.map((r) => (
                    <RecentItem key={r.id} model={r} open={r.id === docId} onOpen={() => openRecent(r.id)} actions={actions} />
                  ))}
                </ul>
              </li>
            ),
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
            <li>
              <GuideLink label={label} />
            </li>
            {renderStep(STEPS.find((s) => s.id === 'settings')!)}
          </ul>
        </li>
      </ul>
    </nav>
  );
}

/** "Documentation": the user guide in a new tab. `label` hides the text on the icon rail, where the tooltip names it. */
export function GuideLink({ label = 'flex-1' }: { label?: string }) {
  const { t } = useT();
  return (
    <a
      href={GUIDE_URL}
      target="_blank"
      rel="noopener"
      aria-label={t('shell.docs.newTab')}
      title={t('shell.docs.newTab')}
      className={`${item(false)} no-underline`}
    >
      <BookOpen className="size-4 shrink-0" aria-hidden />
      <span className={label}>
        {t('shell.docs')}
        <ArrowUpRight className="ml-1 inline size-3.5 align-[-0.125rem] text-fg-faint" aria-hidden />
      </span>
    </a>
  );
}

// Roomy rows on a rounded card, as in the reference; the focused row carries the studio's own focus ring.
const menuItem =
  'flex w-full items-center gap-3 whitespace-nowrap rounded-[var(--radius-md)] px-3 py-2 text-left text-sm text-fg hover:bg-canvas-alt focus-visible:bg-canvas-alt';
const menuBox = 'z-30 w-max min-w-52 rounded-[var(--radius-lg)] border border-line bg-card p-1.5 shadow-[var(--shadow-menu)]';

/** A folder with a small round arrow badge: "Move to project". */
const FolderMove = () => (
  <span className="relative size-4 shrink-0 text-fg-soft" aria-hidden>
    <Folder className="size-4" />
    <span className="absolute -bottom-1 -right-1 flex size-2.5 items-center justify-center rounded-full bg-fg-soft ring-2 ring-card">
      <ArrowRight className="size-2 text-card" strokeWidth={3} />
    </span>
  </span>
);
const LONG_PRESS_MS = 500;

/** Moves focus between a menu's own items with the arrow keys, Home and End. */
function arrowFocus(e: ReactKeyboardEvent<HTMLElement>, box: HTMLElement | null) {
  if (!box || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return false;
  e.preventDefault();
  const items = [...box.querySelectorAll<HTMLElement>(':scope > [role^="menuitem"], :scope > div > [role^="menuitem"]')];
  const at = items.indexOf(document.activeElement as HTMLElement);
  const next =
    e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
  items[next]?.focus();
  return true;
}

/**
 * One model in Pinned or Recent: opens on click. The "…" beside it, a right-click or a long-press on touch opens
 * Pin, Rename, Move to project and Delete.
 */
function RecentItem({ model, open, onOpen, actions }: { model: RecentModel; open: boolean; onOpen: () => void; actions?: ModelActions }) {
  const { t } = useT();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  // The submenu opened by the keyboard takes the focus; opened by hovering the mouse, it leaves it where it is.
  const [sub, setSub] = useState<false | 'pointer' | 'keyboard'>(false);
  const [renaming, setRenaming] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const moveItem = useRef<HTMLButtonElement>(null);
  const subBox = useRef<HTMLDivElement>(null);
  const press = useRef<{ timer: number; x: number; y: number } | undefined>(undefined);
  const longPressed = useRef(false);
  const cancelRename = useRef(false);
  // After Enter or Escape in the name field the keyboard goes back to the "…"; a click elsewhere keeps its focus.
  const refocus = useRef(false);

  const close = (refocus: boolean) => {
    setMenu(null);
    setSub(false);
    if (refocus) trigger.current?.focus();
  };

  useEffect(() => {
    if (!menu) return;
    box.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && close(false);
    window.addEventListener('pointerdown', outside);
    return () => window.removeEventListener('pointerdown', outside);
  }, [menu]);

  // Keep the menu inside the window when it opens near the bottom or the right edge.
  useLayoutEffect(() => {
    const el = box.current;
    if (!menu || !el) return;
    const r = el.getBoundingClientRect();
    const h = document.documentElement.clientHeight;
    const w = document.documentElement.clientWidth;
    if (r.bottom > h - 8) el.style.top = `${Math.max(8, h - 8 - r.height)}px`;
    if (r.right > w - 8) el.style.left = `${Math.max(8, w - 8 - r.width)}px`;
  }, [menu]);

  useEffect(() => {
    if (renaming || !refocus.current) return;
    refocus.current = false;
    trigger.current?.focus();
  }, [renaming]);

  useEffect(() => {
    if (sub === 'keyboard') subBox.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
  }, [sub]);

  if (!actions) {
    return (
      <li>
        <div className="flex items-center rounded-md text-fg-soft hover:bg-card/60 hover:text-fg">
          <TitleButton model={model} open={open} onOpen={onOpen} />
        </div>
      </li>
    );
  }

  const openMenuAt = (x: number, y: number) => {
    setSub(false);
    setMenu({ x, y });
  };
  const run = (fn: () => void) => () => {
    close(false);
    fn();
  };
  const del = run(() => {
    if (window.confirm(t('projects.model.deleteConfirm', { name: model.title }))) actions.remove(model.id);
  });
  const finishRename = (entry: string) => {
    setRenaming(false);
    if (!cancelRename.current) actions.rename(model.id, entry);
  };
  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = undefined;
  };

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    }
    if (e.key === 'Tab') return close(false);
    if (e.key === 'ArrowRight' && document.activeElement === moveItem.current) {
      e.preventDefault();
      setSub('keyboard');
      return;
    }
    arrowFocus(e, box.current);
  };
  const onSubKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' || e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      setSub(false);
      moveItem.current?.focus();
      return;
    }
    if (arrowFocus(e, subBox.current)) e.stopPropagation();
  };

  return (
    <li>
      <div
        ref={root}
        className={`group relative flex items-center rounded-md text-fg-soft hover:bg-card/60 hover:text-fg ${renaming ? '' : 'select-none [-webkit-touch-callout:none]'}`}
        onContextMenu={(e) => {
          if (renaming) return;
          e.preventDefault();
          if (!menu) openMenuAt(e.clientX, e.clientY);
        }}
        onPointerDown={(e) => {
          longPressed.current = false;
          if (e.pointerType !== 'touch' || renaming || menu) return;
          const { clientX: x, clientY: y } = e;
          press.current = {
            x,
            y,
            timer: window.setTimeout(() => {
              press.current = undefined;
              longPressed.current = true;
              openMenuAt(x, y);
            }, LONG_PRESS_MS),
          };
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) cancelPress();
        }}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
        onClickCapture={(e) => {
          // The finger lifting after a long-press must not also open the model.
          if (!longPressed.current) return;
          longPressed.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {renaming ? (
          <input
            autoFocus
            defaultValue={model.title}
            aria-label={t('shell.menu.renameField')}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => finishRename(e.currentTarget.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key !== 'Enter' && e.key !== 'Escape') return;
              e.preventDefault();
              cancelRename.current = e.key === 'Escape';
              refocus.current = true;
              e.currentTarget.blur();
            }}
            className="mx-1 my-0.5 min-w-0 flex-1 rounded-[var(--radius-sm)] border-0 bg-card px-1.5 py-0.5 text-sm text-fg shadow-[inset_0_-2px_0_var(--color-accent)] outline-none"
          />
        ) : (
          <TitleButton model={model} open={open} onOpen={onOpen} />
        )}
        <button
          ref={trigger}
          type="button"
          aria-haspopup="menu"
          aria-expanded={!!menu}
          aria-label={t('shell.recent.actions', { name: model.title })}
          title={t('shell.recent.actions', { name: model.title })}
          onClick={(e) => {
            if (menu) return close(false);
            const r = e.currentTarget.getBoundingClientRect();
            openMenuAt(r.right, r.bottom + 4);
          }}
          className={`mr-1 flex size-6 shrink-0 items-center justify-center rounded text-fg-faint hover:bg-canvas-alt hover:text-fg focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 ${menu ? 'opacity-100' : 'opacity-0'} ${renaming ? 'hidden' : ''}`}
        >
          <Ellipsis className="size-4" aria-hidden />
        </button>
        {menu && (
          // Fixed, so the scrolling sidebar does not clip it; it opens under the pointer or below the "…".
          <div
            ref={box}
            role="menu"
            aria-label={t('shell.recent.actions', { name: model.title })}
            style={{ left: menu.x, top: menu.y }}
            onKeyDown={onMenuKey}
            className={`fixed ${menuBox}`}
          >
            <button
              type="button"
              role="menuitem"
              onPointerEnter={() => setSub(false)}
              onClick={run(() => actions.setPinned(model.id, !model.pinned))}
              className={menuItem}
            >
              {model.pinned ? <PinOff className="size-4 text-fg-soft" aria-hidden /> : <Pin className="size-4 text-fg-soft" aria-hidden />}
              {t(model.pinned ? 'shell.menu.unpin' : 'shell.menu.pin')}
            </button>
            <button
              type="button"
              role="menuitem"
              onPointerEnter={() => setSub(false)}
              onClick={run(() => {
                cancelRename.current = false;
                setRenaming(true);
              })}
              className={menuItem}
            >
              <TextCursorInput className="size-4 text-fg-soft" aria-hidden />
              {t('shell.menu.rename')}
            </button>
            <div className="relative">
              <button
                ref={moveItem}
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={!!sub}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setSub((v) => v || 'pointer')}
                onClick={(e) => {
                  // Enter or Space opens it and moves in; the mouse already opened it by hovering; a tap toggles it.
                  if (e.detail === 0) return setSub('keyboard');
                  if ((e.nativeEvent as PointerEvent).pointerType === 'mouse') return setSub((v) => v || 'pointer');
                  setSub((v) => (v ? false : 'pointer'));
                }}
                className={`${menuItem} ${sub ? 'bg-canvas-alt' : ''}`}
              >
                <FolderMove />
                <span className="flex-1">{t('shell.menu.move')}</span>
                <ChevronRight className="size-4 text-fg-faint" aria-hidden />
              </button>
              {sub && <FolderMenu boxRef={subBox} model={model} actions={actions} onKeyDown={onSubKey} onDone={() => close(false)} />}
            </div>
            <div role="separator" className="mx-1.5 my-1.5 border-t border-line" />
            <button type="button" role="menuitem" onPointerEnter={() => setSub(false)} onClick={del} className={`${menuItem} text-warn`}>
              <Trash2 className="size-4" aria-hidden />
              {t('shell.menu.delete')}
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

function TitleButton({ model, open, onOpen }: { model: RecentModel; open: boolean; onOpen: () => void }) {
  const { t } = useT();
  return (
    <button
      type="button"
      onClick={onOpen}
      title={model.title}
      aria-current={open ? 'true' : undefined}
      className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1 text-left text-sm"
    >
      <span className={`min-w-0 flex-1 truncate ${open ? 'font-medium text-fg' : ''}`}>{model.title}</span>
      {open && <span className="size-2 shrink-0 rounded-full bg-brand" aria-label={t('shell.recent.active')} />}
    </button>
  );
}

/** "Move to project": the library's folders, and a way back out of them. */
function FolderMenu({
  boxRef,
  model,
  actions,
  onKeyDown,
  onDone,
}: {
  boxRef: RefObject<HTMLDivElement | null>;
  model: RecentModel;
  actions: ModelActions;
  onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
  onDone: () => void;
}) {
  const { t } = useT();
  const folders = actions.useFolders();
  const current = model.folderId ?? null;
  const option = (id: string | null, name: string) => (
    <button
      key={id ?? ''}
      type="button"
      role="menuitemradio"
      aria-checked={current === id}
      onClick={() => {
        onDone();
        if (current !== id) actions.moveTo(model.id, id);
      }}
      className={menuItem}
    >
      <Check className={`size-4 text-brand ${current === id ? '' : 'invisible'}`} aria-hidden />
      {name}
    </button>
  );
  return (
    <div ref={boxRef} role="menu" aria-label={t('shell.menu.move')} onKeyDown={onKeyDown} className={`absolute left-full top-0 ml-1 ${menuBox}`}>
      {folders.length === 0 ? (
        <p className="m-0 max-w-56 whitespace-normal px-2.5 py-1.5 text-sm text-fg-soft">{t('shell.menu.noFolders')}</p>
      ) : (
        [option(null, t('projects.loose')), ...folders.map((f) => option(f.id, f.name))]
      )}
    </div>
  );
}
