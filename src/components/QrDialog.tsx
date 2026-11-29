import { Copy, TriangleAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useT } from '../i18n';
import { qrMatrix } from '../lib/qr';
import { encodeModel, shareUrl, starterUrl } from '../lib/share';
import { useStudio } from '../store/useStudio';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { localizeStarter } from '../templates/translations';

type Source = 'starter' | 'model';

/** The QR code with its path drawn as one SVG path: black on white, whatever the theme, so phones can scan it. */
function QrCode({ cells, label }: { cells: boolean[][]; label: string }) {
  const n = cells.length;
  const margin = 4;
  let d = '';
  cells.forEach((row, r) =>
    row.forEach((dark, c) => {
      if (dark) d += `M${c + margin} ${r + margin}h1v1h-1z`;
    }),
  );
  return (
    <svg viewBox={`0 0 ${n + margin * 2} ${n + margin * 2}`} role="img" aria-label={label} className="block size-full" shapeRendering="crispEdges">
      <rect width="100%" height="100%" fill="#FFFFFF" />
      <path d={d} fill="#000000" />
    </svg>
  );
}

/** Large QR code for the projector, so participants open the model on their own device. */
export function QrDialog({ onClose }: { onClose: () => void }) {
  const { t, locale } = useT();
  const model = useStudio((s) => s.model);
  const base = BUILTIN_TEMPLATES.find((m) => m.meta.id === model.meta.id);
  const starter = base && localizeStarter(base, locale);
  const [source, setSource] = useState<Source>(starter ? 'starter' : 'model');
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const starterId = starter?.meta.id;

  // Depends on the starter's id, not the object: localizeStarter makes a new object on every render.
  useEffect(() => {
    let live = true;
    setUrl(null);
    setCopied(false);
    if (source === 'starter' && starterId) setUrl(starterUrl(starterId));
    else void encodeModel(model).then((code) => live && setUrl(shareUrl(code)));
    return () => {
      live = false;
    };
  }, [source, starterId, model]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const cells = url ? qrMatrix(url, source === 'starter' ? 'M' : 'L') : null;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || location.hostname.endsWith('.localhost');

  const option = (value: Source, label: string, disabled = false) => (
    <label className={`flex items-start gap-2 text-sm ${disabled ? 'opacity-40' : ''}`}>
      <input
        type="radio"
        name="qr-source"
        checked={source === value}
        disabled={disabled}
        onChange={() => setSource(value)}
        className="mt-0.5 accent-[var(--color-signature)]"
      />
      {label}
    </label>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(3,3,20,0.45)] p-4"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-label={t('qr.title')} className="flex max-h-full w-[34rem] max-w-full flex-col gap-4 overflow-y-auto rounded-[var(--radius-lg)] border border-line bg-card p-5 shadow-[var(--shadow-lg)]">
        <div className="flex items-center gap-2">
          <h2 className="m-0 flex-1 font-serif text-xl font-semibold tracking-tight">{t('qr.title')}</h2>
          <button
            type="button"
            onClick={onClose}
            title={t('inspector.close')}
            aria-label={t('inspector.close')}
            className="flex size-8 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          {option('starter', starter ? t('qr.source.starter', { title: starter.meta.title }) : t('qr.source.noStarter'), !starter)}
          {option('model', t('qr.source.model'))}
        </fieldset>

        <div className="mx-auto aspect-square w-full max-w-[min(60vh,26rem)] overflow-hidden rounded-[var(--radius-md)] border border-line">
          {cells ? (
            <QrCode cells={cells} label={t('qr.title')} />
          ) : (
            <div className="flex size-full items-center justify-center bg-canvas-alt p-6 text-center text-sm text-fg-soft">
              {url ? t('qr.tooLong') : '...'}
            </div>
          )}
        </div>

        <p className="m-0 text-sm text-fg-soft">{source === 'starter' ? t('qr.explain.starter') : t('qr.explain.model')}</p>

        {local && (
          <p className="m-0 flex gap-2 rounded-[var(--radius-md)] bg-canvas-alt p-3 text-xs text-fg-soft">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
            {t('qr.local')}
          </p>
        )}

        {url && (
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-[var(--radius-md)] bg-canvas-alt px-2.5 py-1.5 text-xs text-fg-soft">{url}</code>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setCopied(true);
                } catch {
                  window.prompt(t('share.copyManually'), url);
                }
              }}
              className="flex shrink-0 items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-xs font-semibold hover:bg-canvas-alt"
            >
              <Copy className="size-3.5" aria-hidden />
              {copied ? t('qr.copied') : t('qr.copy')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
