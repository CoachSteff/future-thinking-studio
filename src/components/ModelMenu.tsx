import { ChevronDown, Download, FileText, FolderOpen, Image as ImageIcon, Link2, QrCode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getEdition, useCanStyleExports } from '../edition';
import { useT } from '../i18n';
import { downloadPng, downloadSvg } from '../lib/exportImage';
import { downloadModel, encodeModel, readModelFile, shareUrl } from '../lib/share';
import { useStudio } from '../store/useStudio';
import { QrDialog } from './QrDialog';

/** The current model's name, with save, open and share behind it. */
export function ModelMenu() {
  const { t } = useT();
  const model = useStudio((s) => s.model);
  const loadModel = useStudio((s) => s.loadModel);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [qr, setQr] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const MenuItems = getEdition().ModelMenuItems;
  const canStyle = useCanStyleExports();

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(id);
  }, [notice]);

  const copyLink = async () => {
    setOpen(false);
    const url = shareUrl(await encodeModel(model));
    try {
      await navigator.clipboard.writeText(url);
      setNotice(t('share.copied'));
    } catch {
      window.prompt(t('share.copyManually'), url);
    }
  };

  const item = 'flex w-full items-center gap-2.5 whitespace-nowrap rounded-[5px] px-2.5 py-1.5 text-left text-sm text-fg hover:bg-canvas-alt';

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={t('shell.model.label')}
        className="flex max-w-[14rem] items-center gap-1.5 rounded-full border border-line px-1.5 py-1 text-xs text-fg-soft hover:border-line-strong hover:text-fg lg:px-2.5"
      >
        <FileText className="size-3.5 shrink-0" aria-hidden />
        <span className="sr-only lg:not-sr-only lg:truncate">{model.meta.title || t('shell.model.none')}</span>
        <ChevronDown className="size-3 shrink-0" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1.5 w-max min-w-60 max-w-[calc(100vw-1.5rem)] rounded-[var(--radius-md)] border border-line bg-card p-1 shadow-[var(--shadow-lg)]">
          {MenuItems && <MenuItems close={() => setOpen(false)} />}
          <button type="button" role="menuitem" className={item} onClick={() => (setOpen(false), downloadModel(model))}>
            <Download className="size-4 text-fg-soft" aria-hidden />
            {t('share.save')}
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => (setOpen(false), downloadSvg(model, canStyle))}>
            <ImageIcon className="size-4 text-fg-soft" aria-hidden />
            {t('share.exportSvg')}
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => (setOpen(false), void downloadPng(model, canStyle))}>
            <ImageIcon className="size-4 text-fg-soft" aria-hidden />
            {t('share.exportPng')}
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => (setOpen(false), fileInput.current?.click())}>
            <FolderOpen className="size-4 text-fg-soft" aria-hidden />
            {t('share.open')}
          </button>
          <button type="button" role="menuitem" className={item} onClick={copyLink}>
            <Link2 className="size-4 text-fg-soft" aria-hidden />
            {t('share.link')}
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => (setOpen(false), setQr(true))}>
            <QrCode className="size-4 text-fg-soft" aria-hidden />
            {t('share.qr')}
          </button>
        </div>
      )}
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (!file) return;
          const m = await readModelFile(file);
          if (m) {
            loadModel(m);
            setNotice(t('share.opened', { title: m.meta.title }));
          } else setNotice(t('share.invalid'));
        }}
      />
      {qr && <QrDialog onClose={() => setQr(false)} />}
      {notice && (
        <div role="status" className="absolute right-0 top-full z-30 mt-1.5 w-max max-w-72 rounded-[var(--radius-md)] bg-fg px-3 py-2 text-xs text-canvas shadow-[var(--shadow-md)]">
          {notice}
        </div>
      )}
    </div>
  );
}
