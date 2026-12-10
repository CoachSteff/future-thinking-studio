import { Minimize2, X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { useT } from '../i18n';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A chart over the whole viewport, as a modal dialog. Focus moves in, Tab stays inside, and on close focus goes back
 * to whatever opened it. Keys stop here, so the canvas shortcuts (Escape clears the selection) stay untouched.
 * With `back`, the way out is a labelled button (B-105) instead of a bare cross.
 */
export function ChartDialog({
  title,
  onClose,
  back,
  status,
  children,
}: {
  title: string;
  onClose: () => void;
  back?: { label: string; title: string };
  /** Shown in the header beside the way out, such as where the run is in time (B-111). */
  status?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useT();
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    return () => opener?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex bg-[rgba(3,3,20,0.45)] p-3"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        // Focusable itself, so a click on the chart keeps focus inside and Escape still reaches the dialog.
        tabIndex={-1}
        className="flex min-w-0 flex-1 flex-col outline-none gap-2 rounded-[var(--radius-lg)] border border-line bg-card p-4 shadow-[var(--shadow-lg)]"
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'Tab') {
            const items = [...(dialog.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
            if (!items.length) return;
            const first = items[0];
            const last = items[items.length - 1];
            if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }}
      >
        <div className="flex items-center gap-2">
          <h2 className="m-0 flex-1 text-sm font-semibold">{title}</h2>
          {status}
          {back ? (
            <button
              ref={close}
              type="button"
              data-shrink
              onClick={onClose}
              title={back.title}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-card px-3 py-1.5 text-sm font-semibold text-fg transition-colors hover:bg-canvas-alt"
            >
              <Minimize2 className="size-4" aria-hidden />
              {back.label}
            </button>
          ) : (
            <button
              ref={close}
              type="button"
              onClick={onClose}
              title={t('inspector.close')}
              aria-label={t('inspector.close')}
              className="flex size-8 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg"
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
