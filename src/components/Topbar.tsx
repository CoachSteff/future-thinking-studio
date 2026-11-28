import { getEdition } from '../edition';
import { type MessageKey, useT } from '../i18n';
import { stepHint, stepLabel } from '../lib/steps';
import { useStudio } from '../store/useStudio';
import { LanguageSwitch } from './LanguageSwitch';
import { ModelMenu } from './ModelMenu';
import { ThemeSwitch } from './ThemeSwitch';

export function Topbar() {
  const { t } = useT();
  const step = useStudio((s) => s.step);
  const meta = useStudio((s) => s.model.meta);
  // On the diagram the participant's own title and description lead; elsewhere the step says where you are.
  const screenId = useStudio((s) => s.screen);
  const screen = getEdition().screens?.find((x) => x.id === screenId);
  const TopbarExtra = getEdition().TopbarExtra;
  const own = !screen && step === 'map' && meta.title.trim() !== '';
  const title = screen ? t(screen.label as MessageKey) : own ? meta.title : t(stepLabel(step));
  const subtitle = screen ? '' : own ? meta.description.trim() || t(stepHint(step)) : t(stepHint(step));

  return (
    <header className="flex h-[var(--topbar-height)] shrink-0 items-center gap-2 border-b border-line px-4 lg:gap-3 lg:px-5">
      <h1 className="m-0 min-w-0 shrink truncate font-serif text-lg font-semibold tracking-tight" title={title}>
        {title}
      </h1>
      <span className="hidden min-w-0 flex-1 truncate text-sm text-fg-faint xl:inline" title={subtitle}>
        {subtitle}
      </span>
      <div className="ml-auto flex shrink-0 items-center gap-1.5 lg:gap-2">
        <ModelMenu />
        <LanguageSwitch />
        <ThemeSwitch />
        {TopbarExtra && <TopbarExtra />}
      </div>
    </header>
  );
}
