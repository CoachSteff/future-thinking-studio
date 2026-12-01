import type { ReactNode } from 'react';

/** The Studio's segmented control: a tinted track, the chosen option raised as a card. */
export function Segmented({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset aria-label={label} className="m-0 inline-flex rounded-md border border-line bg-canvas-alt p-0.5">
      {children}
    </fieldset>
  );
}

export function SegmentedOption({
  pressed,
  onClick,
  title,
  lang,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  title: string;
  lang?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      lang={lang}
      aria-pressed={pressed}
      title={title}
      onClick={onClick}
      className={[
        // On touch the 44 px target is wider than the label, so it is centred, and it takes the top bar's 12 px text.
        'flex items-center justify-center gap-1.5 rounded-[5px] px-1.5 py-1 text-[11px] font-semibold leading-[14px] tracking-[0.04em] transition-colors pointer-coarse:text-xs',
        pressed ? 'bg-card text-fg shadow-sm' : 'text-fg-faint hover:text-fg',
      ].join(' ')}
    >
      {children}
    </button>
  );
}
