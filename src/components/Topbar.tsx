import { useEffect, useRef, useState } from 'react';
import { getEdition } from '../edition';
import { type MessageKey, useT } from '../i18n';
import { renamed } from '../lib/rename';
import { stepHint, stepLabel } from '../lib/steps';
import { useStudio } from '../store/useStudio';
import { LanguageSwitch } from './LanguageSwitch';
import { ModelMenu } from './ModelMenu';
import { ThemeSwitch } from './ThemeSwitch';

// The title, its button and its field share one box, so switching between them does not move the bar.
const titleText = 'm-0 min-w-0 max-w-full truncate font-serif text-lg font-semibold tracking-tight';

export function Topbar() {
  const { t } = useT();
  const step = useStudio((s) => s.step);
  const meta = useStudio((s) => s.model.meta);
  const patchModel = useStudio((s) => s.patchModel);
  // On the diagram the participant's own title and description lead; elsewhere the step says where you are.
  const screenId = useStudio((s) => s.screen);
  const screen = getEdition().screens?.find((x) => x.id === screenId);
  const TopbarExtra = getEdition().TopbarExtra;
  const own = !screen && step === 'map' && meta.title.trim() !== '';
  const title = screen ? t(screen.label as MessageKey) : own ? meta.title : t(stepLabel(step));
  const subtitle = screen ? '' : own ? meta.description.trim() || t(stepHint(step)) : t(stepHint(step));
  // Only the diagram's title is the model's name, so only there can it be renamed in place.
  const editable = !screen && step === 'map';
  const [editing, setEditing] = useState(false);
  if (editing && !editable) setEditing(false);
  const cancelled = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  // After Enter or Escape the keyboard stays on the title; a click elsewhere keeps its own focus.
  const refocus = useRef(false);
  useEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    button.current?.focus();
  }, [editing]);

  const finish = (entry: string) => {
    setEditing(false);
    if (cancelled.current) return;
    const next = renamed(entry, meta.title);
    if (next !== null) patchModel({ meta: { ...meta, title: next } });
  };

  return (
    <header className="flex h-[var(--topbar-height)] shrink-0 items-center gap-2 border-b border-line px-4 lg:gap-3 lg:px-5">
      <h1 className={`${titleText} shrink ${editable ? '-ml-1' : ''}`} title={editing ? undefined : title}>
        {editable && editing ? (
          <input
            autoFocus
            defaultValue={meta.title}
            placeholder={title}
            aria-label={t('shell.title.rename')}
            size={Math.max(8, Math.min(40, title.length + 2))}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => finish(e.currentTarget.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key !== 'Enter' && e.key !== 'Escape') return;
              e.preventDefault();
              cancelled.current = e.key === 'Escape';
              refocus.current = true;
              e.currentTarget.blur();
            }}
            className={`${titleText} block rounded-[var(--radius-sm)] border-0 bg-canvas-alt px-1 text-fg shadow-[inset_0_-2px_0_var(--color-accent)] outline-none [line-height:inherit] placeholder:text-fg-faint`}
          />
        ) : editable ? (
          <button
            ref={button}
            type="button"
            title={t('shell.title.rename.hint')}
            onClick={() => {
              cancelled.current = false;
              setEditing(true);
            }}
            className={`${titleText} block cursor-text rounded-[var(--radius-sm)] border-0 bg-transparent px-1 text-left text-inherit [line-height:inherit] hover:bg-canvas-alt focus-visible:shadow-[inset_0_0_0_2px_var(--color-accent)] focus-visible:outline-none`}
          >
            {title}
          </button>
        ) : (
          title
        )}
      </h1>
      <span className="hidden min-w-0 flex-1 truncate text-sm text-fg-faint xl:inline" title={subtitle}>
        {subtitle}
      </span>
      <div className="ml-auto flex shrink-0 items-center gap-1.5 lg:gap-2">
        <ModelMenu />
        <LanguageSwitch />
        {/* A phone in portrait has no room for it here; Settings keeps it. */}
        <div className="contents max-[30rem]:hidden">
          <ThemeSwitch />
        </div>
        {TopbarExtra && <TopbarExtra />}
      </div>
    </header>
  );
}
