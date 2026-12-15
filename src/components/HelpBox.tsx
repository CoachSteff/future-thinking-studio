import { ChevronDown, CircleHelp } from 'lucide-react';
import { useState } from 'react';
import { type MessageKey, useT } from '../i18n';
import { useShortLandscape } from '../lib/touch';

/**
 * The help at the foot of a side panel: the title and explanation of one topic (a key under `help.` in the
 * catalogue), with an optional practical hint below it. A `foldable` box on a short screen (a phone on its side,
 * B-098) shows only its title, as a button that opens the full text.
 */
export function HelpBox({ topic, hint, className = '', foldable = false }: { topic: string; hint?: string; className?: string; foldable?: boolean }) {
  const { t } = useT();
  const short = useShortLandscape();
  const [open, setOpen] = useState(false);
  const title = t(`help.${topic}.title` as MessageKey);
  const folded = foldable && short;
  return (
    <div data-help-box className={`overflow-y-auto border-t border-line bg-canvas-alt/60 px-4 py-3 ${className}`} aria-live="polite">
      {folded ? (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="-mx-2 -my-1 flex w-[calc(100%+1rem)] items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs font-semibold text-fg"
        >
          <CircleHelp className="size-3.5 shrink-0 text-brand" aria-hidden />
          <span className="min-w-0 flex-1">{title}</span>
          <ChevronDown className={`size-4 shrink-0 text-fg-faint ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      ) : (
        <p className="m-0 flex items-center gap-1.5 text-xs font-semibold text-fg">
          <CircleHelp className="size-3.5 shrink-0 text-brand" aria-hidden />
          {title}
        </p>
      )}
      {(!folded || open) && (
        <>
          <p className="m-0 mt-1 whitespace-pre-line text-xs leading-relaxed text-fg-soft">{t(`help.${topic}` as MessageKey)}</p>
          {hint && <p className="m-0 mt-2 text-xs leading-relaxed text-fg-faint">{hint}</p>}
        </>
      )}
    </div>
  );
}

/** Reads the help topic of whatever was clicked or focused: the nearest element naming one in `data-help`. */
export const helpTarget = (e: React.SyntheticEvent) => (e.target as HTMLElement).closest<HTMLElement>('[data-help]')?.dataset.help;
