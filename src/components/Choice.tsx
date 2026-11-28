import type { ReactNode } from 'react';

/** A labelled segmented choice for the side panel: one row of options, the chosen one raised. */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
  vertical = false,
}: {
  /** Stack the options, for labels too long to share one row. */
  vertical?: boolean;
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 p-0 text-xs font-semibold text-fg-soft">{label}</legend>
      <div className={`flex rounded-md border border-line bg-canvas-alt p-0.5 ${vertical ? 'flex-col' : ''}`}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={[
              `flex min-w-0 flex-1 items-center gap-1 rounded-[5px] px-2 py-1.5 text-xs transition-colors ${vertical ? 'justify-start' : 'justify-center'}`,
              value === o.value ? 'bg-card font-semibold text-fg shadow-sm' : 'text-fg-soft hover:text-fg',
            ].join(' ')}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
