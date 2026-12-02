import { CONSTANTS, FUNCTIONS } from '../engine/formula';
import { type MessageKey, useT } from '../i18n';

/** Text around the cursor: `before` goes in front of the selection, `after` behind it. */
export interface Snippet {
  before: string;
  after?: string;
}

const OPERATORS: { sign: string; name: string; snippet: Snippet }[] = [
  { sign: '+', name: 'add', snippet: { before: ' + ' } },
  { sign: '−', name: 'subtract', snippet: { before: ' - ' } },
  { sign: '×', name: 'multiply', snippet: { before: ' * ' } },
  { sign: '÷', name: 'divide', snippet: { before: ' / ' } },
  { sign: '^', name: 'power', snippet: { before: '^' } },
  { sign: '(', name: 'open', snippet: { before: '(', after: ')' } },
  { sign: ')', name: 'close', snippet: { before: ')' } },
  { sign: ';', name: 'separator', snippet: { before: '; ' } },
  { sign: '<', name: 'lt', snippet: { before: ' < ' } },
  { sign: '<=', name: 'le', snippet: { before: ' <= ' } },
  { sign: '>', name: 'gt', snippet: { before: ' > ' } },
  { sign: '>=', name: 'ge', snippet: { before: ' >= ' } },
  { sign: '=', name: 'eq', snippet: { before: ' = ' } },
  { sign: '<>', name: 'ne', snippet: { before: ' <> ' } },
];

/**
 * Puts a snippet around the selection, so a function wraps what is selected. Spaces the snippet brings are dropped
 * where the text already has one. The cursor lands inside an empty pair of brackets, else after the snippet.
 */
export function insertSnippet(text: string, from: number, to: number, { before, after = '' }: Snippet) {
  let head = before;
  if (head.startsWith(' ') && (from === 0 || /\s$/.test(text.slice(0, from)))) head = head.trimStart();
  let tail = after;
  const rest = text.slice(to);
  if (!tail && head.endsWith(' ') && /^\s/.test(rest)) head = head.trimEnd();
  if (tail.endsWith(' ') && /^\s/.test(rest)) tail = tail.trimEnd();
  const picked = text.slice(from, to);
  const next = text.slice(0, from) + head + picked + tail + rest;
  const cursor = from + head.length + picked.length + (picked || !tail ? tail.length : 0);
  return { text: next, cursor };
}

const button =
  'flex min-h-8 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-canvas px-2 font-mono text-[13px] text-fg hover:bg-canvas-alt';

/** Buttons for every operator, every function the engine knows and its constants, each named in plain words. */
export function FormulaPalette({ onInsert }: { onInsert: (snippet: Snippet) => void }) {
  const { t } = useT();
  const word = (name: string) => t(`formula.word.${name}` as MessageKey);
  const keep = (e: React.MouseEvent) => e.preventDefault();
  return (
    <div data-formula-palette className="flex flex-col gap-2 text-[11px] text-fg-faint">
      <section className="flex flex-col gap-1" aria-label={t('formula.operators')}>
        <span>{t('formula.operators')}</span>
        <div className="flex flex-wrap gap-1">
          {OPERATORS.map((o) => (
            <button
              key={o.name}
              type="button"
              data-insert={o.snippet.before.trim()}
              aria-label={t(`formula.op.${o.name}` as MessageKey)}
              title={t(`formula.op.${o.name}` as MessageKey)}
              onMouseDown={keep}
              onClick={() => onInsert(o.snippet)}
              className={`${button} min-w-9`}
            >
              {o.sign}
            </button>
          ))}
        </div>
      </section>
      <section className="flex flex-col gap-1" aria-label={t('formula.functions')}>
        <span>{t('formula.functions')}</span>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-1">
          {FUNCTIONS.map((name) => (
            <button
              key={name}
              type="button"
              data-insert={name}
              aria-label={`${name}: ${word(name)}`}
              title={word(name)}
              onMouseDown={keep}
              onClick={() => onInsert({ before: `${name}(`, after: ')' })}
              className={`${button} flex-col items-start py-1 text-left`}
            >
              <span>{name}()</span>
              <span className="truncate font-sans text-[10px] text-fg-faint">{word(name)}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="flex flex-col gap-1" aria-label={t('formula.constants')}>
        <span>{t('formula.constants')}</span>
        <div className="flex flex-wrap gap-1">
          {CONSTANTS.map((name) => (
            <button
              key={name}
              type="button"
              data-insert={name}
              aria-label={`${name}: ${word(name)}`}
              title={word(name)}
              onMouseDown={keep}
              onClick={() => onInsert({ before: name })}
              className={`${button} min-w-9`}
            >
              {name}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
