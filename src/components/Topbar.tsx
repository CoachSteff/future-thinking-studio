import { useT } from '../i18n';
import { stepHint, stepLabel } from '../lib/steps';
import { useStudio } from '../store/useStudio';
import { LanguageSwitch } from './LanguageSwitch';
import { ModelMenu } from './ModelMenu';
import { ThemeSwitch } from './ThemeSwitch';

export function Topbar() {
  const { t } = useT();
  const step = useStudio((s) => s.step);

  return (
    <header className="flex h-[var(--topbar-height)] shrink-0 items-center gap-2 border-b border-line px-4 lg:gap-3 lg:px-5">
      <h1 className="m-0 min-w-0 truncate font-serif text-lg font-semibold tracking-tight">{t(stepLabel(step))}</h1>
      <span className="hidden truncate text-sm text-fg-faint xl:inline">{t(stepHint(step))}</span>
      <div className="ml-auto flex shrink-0 items-center gap-1.5 lg:gap-2">
        <ModelMenu />
        <LanguageSwitch />
        <ThemeSwitch />
      </div>
    </header>
  );
}
