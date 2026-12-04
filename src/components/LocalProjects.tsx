import { CheckSquare, Folder, FolderPlus, Pencil, Trash2, X } from 'lucide-react';
import { createContext, useContext, useEffect, useState } from 'react';
import { useT } from '../i18n';
import { selectRange } from '../lib/selection';
import { deleteModel, deleteModels, type LibraryFolder, type SavedModel, useLibrary } from '../store/useLibrary';
import { useStudio } from '../store/useStudio';
import { MiniMap } from './MiniMap';

const input = 'min-w-0 flex-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-sm';
const pill =
  'inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm text-fg hover:border-line-strong';
const iconButton = 'flex size-7 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg';

/** The models picked for deleting together; while any are picked, a card toggles instead of opening. */
interface Selection {
  selected: ReadonlySet<string>;
  toggle: (id: string, range: boolean) => void;
}
const SelectionContext = createContext<Selection>({ selected: new Set(), toggle: () => {} });

/** "My models" for the community edition: what this browser keeps, in one level of folders. */
export function LocalProjects() {
  const { t } = useT();
  const models = useLibrary((s) => s.models);
  const folders = useLibrary((s) => s.folders);
  const createFolder = useLibrary((s) => s.createFolder);
  const [creating, setCreating] = useState(false);
  const loose = models.filter((m) => !m.folderId || !folders.some((f) => f.id === m.folderId));
  // The order on screen, folder by folder and then the loose ones, so Shift-click takes what lies in between.
  const order = [...folders.flatMap((f) => models.filter((m) => m.folderId === f.id)), ...loose].map((m) => m.id);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  // A model deleted elsewhere (the sidebar menu) drops out of the selection by itself.
  const selected = new Set(order.filter((id) => picked.has(id)));
  const selecting = selected.size > 0;
  const cancel = () => {
    setPicked(new Set());
    setAnchor(null);
  };
  const toggle = (id: string, range: boolean) => {
    setPicked(selectRange(selected, order, id, range ? anchor : null));
    setAnchor(id);
  };
  const removeSelected = () => {
    if (!window.confirm(t('projects.select.deleteConfirm', { n: selected.size }))) return;
    deleteModels([...selected]);
    cancel();
  };

  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) cancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selecting]);

  return (
    <SelectionContext.Provider value={{ selected, toggle }}>
    <section className="flex flex-col gap-4" data-own-models>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 font-serif text-2xl font-semibold tracking-tight">{t('projects.mine.title')}</h2>
          <p className="m-0 text-fg-soft">{t('projects.mine.intro')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {models.length > 1 && selected.size < models.length && (
            <button type="button" className={pill} data-select-all onClick={() => setPicked(new Set(order))}>
              <CheckSquare className="size-4" aria-hidden />
              {t('projects.select.all')}
            </button>
          )}
          {!creating && (
            <button type="button" className={pill} onClick={() => setCreating(true)}>
              <FolderPlus className="size-4" aria-hidden />
              {t('projects.folder.new')}
            </button>
          )}
        </div>
      </div>
      <p aria-live="polite" className="sr-only" data-selection-live>
        {selecting ? t('projects.select.count', { n: selected.size }) : ''}
      </p>
      {selecting && (
        <div
          data-selection-bar
          className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-[var(--radius-lg)] border border-brand bg-card p-2 pl-4 shadow-[var(--shadow-md)]"
        >
          <span className="flex-1 text-sm font-semibold tabular">{t('projects.select.count', { n: selected.size })}</span>
          <button
            type="button"
            data-selection-delete
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-crimson)] px-3 py-1.5 text-sm font-semibold text-white"
            onClick={removeSelected}
          >
            <Trash2 className="size-3.5" aria-hidden />
            {t('projects.select.delete')}
          </button>
          <button type="button" className={pill} data-selection-cancel onClick={cancel}>
            <X className="size-3.5" aria-hidden />
            {t('projects.select.cancel')}
          </button>
        </div>
      )}
      {creating && (
        <NameForm
          initial=""
          submitLabel={t('projects.folder.create')}
          onSubmit={(name) => {
            createFolder(name || t('projects.folder.untitled'));
            setCreating(false);
          }}
          onCancel={() => setCreating(false)}
        />
      )}
      {models.length === 0 && folders.length === 0 && <p className="m-0 text-sm text-fg-faint">{t('projects.mine.empty')}</p>}
      {folders.map((f) => (
        <FolderSection key={f.id} folder={f} models={models.filter((m) => m.folderId === f.id)} />
      ))}
      {loose.length > 0 && (
        <div className="flex flex-col gap-2">
          {folders.length > 0 && <h3 className="m-0 text-sm font-semibold text-fg-soft">{t('projects.loose')}</h3>}
          <ModelGrid models={loose} />
        </div>
      )}
    </section>
    </SelectionContext.Provider>
  );
}

function NameForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: string;
  submitLabel: string;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const { t } = useT();
  const [name, setName] = useState(initial);
  return (
    <form
      className="flex max-w-md items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(name.trim().slice(0, 80));
      }}
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.currentTarget.value)}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
        placeholder={t('projects.folder.name')}
        aria-label={t('projects.folder.name')}
        className={input}
      />
      <button type="submit" className={pill}>
        {submitLabel}
      </button>
      <button type="button" className="text-sm text-fg-soft hover:text-fg" onClick={onCancel}>
        {t('projects.folder.cancel')}
      </button>
    </form>
  );
}

function FolderSection({ folder, models }: { folder: LibraryFolder; models: SavedModel[] }) {
  const { t } = useT();
  const renameFolder = useLibrary((s) => s.renameFolder);
  const deleteFolder = useLibrary((s) => s.deleteFolder);
  const [renaming, setRenaming] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      {renaming ? (
        <NameForm
          initial={folder.name}
          submitLabel={t('projects.folder.rename')}
          onSubmit={(name) => {
            if (name) renameFolder(folder.id, name);
            setRenaming(false);
          }}
          onCancel={() => setRenaming(false)}
        />
      ) : (
        <div className="flex items-center gap-1.5">
          <Folder className="size-4 text-fg-soft" aria-hidden />
          <h3 className="m-0 text-sm font-semibold">{folder.name}</h3>
          <button type="button" className={iconButton} title={t('projects.folder.rename')} onClick={() => setRenaming(true)}>
            <Pencil className="size-3.5" aria-hidden />
            <span className="sr-only">{t('projects.folder.rename')}</span>
          </button>
          <button
            type="button"
            className={iconButton}
            title={t('projects.folder.delete')}
            onClick={() => window.confirm(t('projects.folder.deleteConfirm', { name: folder.name })) && deleteFolder(folder.id)}
          >
            <Trash2 className="size-3.5" aria-hidden />
            <span className="sr-only">{t('projects.folder.delete')}</span>
          </button>
        </div>
      )}
      {models.length > 0 ? <ModelGrid models={models} /> : <p className="m-0 text-sm text-fg-faint">{t('projects.folder.empty')}</p>}
    </div>
  );
}

function ModelGrid({ models }: { models: SavedModel[] }) {
  return (
    // A card needs ~29rem to show 20 title characters beside the checkbox, thumbnail and folder menu.
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,29rem),1fr))] gap-3">
      {models.map((m) => (
        <ModelCard key={m.id} saved={m} />
      ))}
    </div>
  );
}

function ModelCard({ saved }: { saved: SavedModel }) {
  const { t } = useT();
  const folders = useLibrary((s) => s.folders);
  const moveTo = useLibrary((s) => s.moveTo);
  const docId = useStudio((s) => s.docId);
  const { selected, toggle } = useContext(SelectionContext);
  const checked = selected.has(saved.id);
  const open = docId === saved.id;
  const title = saved.model.meta.title || t('frame.blank.untitled');

  const openModel = () => {
    const studio = useStudio.getState();
    if (!open) studio.loadModel(saved.model, saved.id);
    studio.setStep('map');
  };
  const del = () => {
    if (window.confirm(t('projects.model.deleteConfirm', { name: title }))) deleteModel(saved.id);
  };

  return (
    <div
      className={[
        'flex overflow-hidden rounded-[var(--radius-lg)] border bg-card shadow-[var(--shadow-sm)]',
        checked ? 'border-brand ring-2 ring-brand' : open ? 'border-brand ring-1 ring-brand' : 'border-line',
      ].join(' ')}
      data-model-card={saved.id}
    >
      <label className="flex w-9 shrink-0 cursor-pointer items-center justify-center border-r border-line hover:bg-canvas-alt/60 pointer-coarse:w-11">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => toggle(saved.id, 'shiftKey' in e.nativeEvent && (e.nativeEvent as MouseEvent).shiftKey)}
          aria-label={t('projects.select.model', { name: title })}
          className="size-4 cursor-pointer accent-brand pointer-coarse:size-5"
        />
      </label>
      <button
        type="button"
        onClick={(e) => (selected.size > 0 ? toggle(saved.id, e.shiftKey) : openModel())}
        className="flex min-w-0 flex-1 items-center gap-3 p-2.5 text-left hover:bg-canvas-alt/60"
      >
        <MiniMap model={saved.model} className="block h-14 w-20 shrink-0 rounded-md border border-line bg-canvas-alt" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate font-semibold" title={title}>
            {title}
          </span>
          <span className="text-xs tabular text-fg-faint">
            {open ? t('shell.recent.active') : t('frame.starters.factors', { n: saved.model.factors.length })}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 flex-col items-end justify-between gap-1 border-l border-line p-1.5">
        {folders.length > 0 && (
          <select
            value={saved.folderId ?? ''}
            onChange={(e) => moveTo(saved.id, e.currentTarget.value || null)}
            aria-label={t('projects.model.move')}
            title={t('projects.model.move')}
            className="max-w-28 rounded-md border border-line bg-canvas px-1.5 py-1 text-xs"
          >
            <option value="">{t('projects.loose')}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}
        <button type="button" className={iconButton} title={t('projects.model.delete')} onClick={del}>
          <Trash2 className="size-3.5" aria-hidden />
          <span className="sr-only">{t('projects.model.delete')}</span>
        </button>
      </div>
    </div>
  );
}
