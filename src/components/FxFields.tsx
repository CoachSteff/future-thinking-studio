import { useT } from '../i18n';

const field = 'w-full rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1.5 text-sm text-fg';

/** The ƒx switch: opens the exact values behind a simple choice. */
export function FxToggle({ open, onClick, help }: { open: boolean; onClick: () => void; help: string }) {
  const { t } = useT();
  return (
    <button
      type="button"
      data-help={help}
      onClick={onClick}
      aria-pressed={open}
      title={t('fx.toggle')}
      className={[
        'rounded-md border px-1.5 py-0.5 font-serif text-xs italic leading-none',
        open ? 'border-brand bg-brand-soft text-fg' : 'border-line text-fg-soft hover:border-line-strong hover:text-fg',
      ].join(' ')}
    >
      ƒx<span className="sr-only"> {t('fx.toggle')}</span>
    </button>
  );
}

/** A number typed exactly; empty means "not set". Commits on blur or Enter. */
export function NumberField(props: { label: string; value: number | undefined; placeholder?: string; disabled?: boolean; onCommit: (v: number | undefined) => void }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] font-semibold text-fg-soft">{props.label}</span>
      <input
        key={`${props.value}`}
        type="number"
        step="any"
        defaultValue={props.value ?? ''}
        placeholder={props.placeholder}
        disabled={props.disabled}
        className={`${field} disabled:opacity-50`}
        onBlur={(e) => {
          const raw = e.currentTarget.value.trim();
          const n = raw === '' ? undefined : Number(raw);
          if (n !== undefined && !Number.isFinite(n)) return;
          if (n !== props.value) props.onCommit(n);
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  );
}
