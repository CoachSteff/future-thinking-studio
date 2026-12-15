import { type LucideIcon, PanelRightClose, SlidersHorizontal } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { useT } from '../i18n';
import { usePreferences } from '../lib/preferences';

// Set when a person folds or opens a panel, so the button that replaces the one they pressed takes the focus.
let focusPending = false;

function useFocusWhen(show: boolean) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (show && focusPending) {
      focusPending = false;
      ref.current?.focus();
    }
  }, [show]);
  return ref;
}

/**
 * Folded or open: by default the setting every tab shares and remembers. A panel that must not follow it (the
 * Presentation's step list while presenting full screen) passes its own `collapsed` and `onCollapsedChange`.
 */
interface FoldProps {
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
}

function useFold({ collapsed, onCollapsedChange }: FoldProps) {
  const shared = usePreferences((s) => s.inspectorCollapsed);
  const setShared = usePreferences((s) => s.setInspectorCollapsed);
  return [collapsed ?? shared, onCollapsedChange ?? setShared] as const;
}

/** The button in a side panel's header that folds it; every tab shares one remembered setting. */
export function PanelCollapseButton({ className = 'flex', ...fold }: { className?: string } & FoldProps) {
  const { t } = useT();
  const [collapsed, setCollapsed] = useFold(fold);
  const ref = useFocusWhen(!collapsed);
  return (
    <button
      ref={ref}
      type="button"
      onClick={() => ((focusPending = true), setCollapsed(true))}
      title={t('inspector.collapse')}
      aria-label={t('inspector.collapse')}
      aria-expanded
      className={`${className} size-7 shrink-0 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg`}
    >
      <PanelRightClose className="size-4" aria-hidden />
    </button>
  );
}

/**
 * What a folded side panel leaves: a narrow strip on wide screens (the title runs down it), a bar across the foot
 * below them, where the panel stacks under the content. Pressing it opens the panel again.
 */
export function CollapsedPanel({
  title,
  icon: Icon = SlidersHorizontal,
  className = 'flex',
  ...fold
}: { title: string; icon?: LucideIcon; className?: string } & FoldProps) {
  const { t } = useT();
  const [, setCollapsed] = useFold(fold);
  const ref = useFocusWhen(true);
  return (
    <div data-ui data-collapsed-panel className={`${className} shrink-0 border-t border-line bg-card px-2 py-1 lg:flex lg:w-11 lg:flex-col lg:items-center lg:border-l lg:border-t-0 lg:px-0 lg:py-2`}>
      <button
        ref={ref}
        type="button"
        onClick={() => ((focusPending = true), setCollapsed(false))}
        title={t('inspector.expand')}
        aria-label={`${t('inspector.expand')}: ${title}`}
        aria-expanded={false}
        className="flex items-center gap-2 rounded-md px-2 py-2 text-fg-soft hover:bg-canvas-alt hover:text-fg lg:flex-col lg:px-1.5"
      >
        <Icon className="size-4 text-brand" aria-hidden />
        <span className="text-xs font-semibold lg:[writing-mode:vertical-rl]">{title}</span>
      </button>
    </div>
  );
}

/**
 * The side panel of a step other than the Map: beside the content on wide screens, under it below them. It folds
 * and opens like the Map's inspector and shares its remembered setting, so a folded panel stays folded on every tab.
 */
export function SidePanel({
  title,
  icon,
  className = '',
  children,
  ...fold
}: { title: string; icon?: LucideIcon; className?: string; children: ReactNode } & FoldProps) {
  const [collapsed] = useFold(fold);
  if (collapsed) return <CollapsedPanel title={title} icon={icon} {...fold} />;
  return (
    <aside data-ui className={`flex flex-col border-t border-line bg-card lg:w-80 lg:border-l lg:border-t-0 ${className}`}>
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <h2 className="m-0 flex-1 truncate text-sm font-semibold">{title}</h2>
        <PanelCollapseButton {...fold} />
      </div>
      {children}
    </aside>
  );
}
