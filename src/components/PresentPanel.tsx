import { ListOrdered } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useT } from '../i18n';
import { useShortLandscape } from '../lib/touch';
import { SidePanel } from './SidePanel';

export interface PresentStepInfo {
  title: string;
  note: string;
}

/**
 * The Presentation's side panel: what the current step explains, and every step, each one a jump. It folds like
 * every other tab's panel; while presenting full screen it starts folded, so the audience sees only the diagram.
 */
export function PresentPanel({
  steps,
  at,
  presenting,
  onJump,
}: {
  steps: PresentStepInfo[];
  at: number;
  presenting: boolean;
  onJump: (index: number) => void;
}) {
  const { t } = useT();
  const [openWhilePresenting, setOpenWhilePresenting] = useState(false);
  useEffect(() => setOpenWhilePresenting(false), [presenting]);
  // A phone on its side (B-098) has no room for the list beside the diagram either: it starts folded there too.
  const short = useShortLandscape();
  const fold = presenting || short ? { collapsed: !openWhilePresenting, onCollapsedChange: (c: boolean) => setOpenWhilePresenting(!c) } : {};
  const current = steps[at];

  return (
    <SidePanel title={t('present.panel')} icon={ListOrdered} className="shrink-0 lg:min-h-0" {...fold}>
      <div data-present-panel className="flex flex-col gap-4 p-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <section data-present-current>
          <div className="mb-1 text-xs font-semibold uppercase tracking-[0.06em] text-fg-faint tabular">
            {t('present.progress', { n: at + 1, total: steps.length })}
          </div>
          <h3 className="m-0 font-serif text-lg font-semibold tracking-tight">{current.title}</h3>
          <p className="m-0 mt-1 text-sm text-fg-soft">{current.note}</p>
        </section>
        <nav aria-label={t('present.panel.all')}>
          <h3 className="m-0 mb-1 text-xs font-semibold uppercase tracking-[0.06em] text-fg-faint">{t('present.panel.all')}</h3>
          <ol className="m-0 flex list-none flex-col gap-0.5 p-0">
            {steps.map((s, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => onJump(i)}
                  aria-current={i === at ? 'step' : undefined}
                  className={`flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm ${
                    i === at ? 'bg-canvas-alt font-semibold text-fg' : 'text-fg-soft hover:bg-canvas-alt hover:text-fg'
                  }`}
                >
                  <span className={`w-5 shrink-0 text-right tabular text-xs ${i === at ? 'text-brand' : 'text-fg-faint'}`}>{i + 1}</span>
                  {/* Walkthrough titles often carry their own number; the list numbers them already. */}
                  <span className="min-w-0 flex-1">{s.title.replace(new RegExp(`^${i + 1}\\.\\s+`), '')}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>
    </SidePanel>
  );
}
