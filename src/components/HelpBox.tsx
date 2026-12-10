import { CircleHelp } from 'lucide-react';
import { type MessageKey, useT } from '../i18n';

/**
 * The help at the foot of a side panel: the title and explanation of one topic (a key under `help.` in the
 * catalogue), with an optional practical hint below it.
 */
export function HelpBox({ topic, hint, className = '' }: { topic: string; hint?: string; className?: string }) {
  const { t } = useT();
  return (
    <div data-help-box className={`overflow-y-auto border-t border-line bg-canvas-alt/60 px-4 py-3 ${className}`} aria-live="polite">
      <p className="m-0 flex items-center gap-1.5 text-xs font-semibold text-fg">
        <CircleHelp className="size-3.5 shrink-0 text-brand" aria-hidden />
        {t(`help.${topic}.title` as MessageKey)}
      </p>
      <p className="m-0 mt-1 whitespace-pre-line text-xs leading-relaxed text-fg-soft">{t(`help.${topic}` as MessageKey)}</p>
      {hint && <p className="m-0 mt-2 text-xs leading-relaxed text-fg-faint">{hint}</p>}
    </div>
  );
}

/** Reads the help topic of whatever was clicked or focused: the nearest element naming one in `data-help`. */
export const helpTarget = (e: React.SyntheticEvent) => (e.target as HTMLElement).closest<HTMLElement>('[data-help]')?.dataset.help;
