import { Monitor, Moon, Sun } from 'lucide-react';
import { type MessageKey, useT } from '../i18n';
import { type ThemeChoice, useTheme } from '../lib/theme';
import { Segmented, SegmentedOption } from './Segmented';

const OPTIONS: { value: ThemeChoice; label: MessageKey; Icon: typeof Sun }[] = [
  { value: 'system', label: 'shell.theme.system', Icon: Monitor },
  { value: 'light', label: 'shell.theme.light', Icon: Sun },
  { value: 'dark', label: 'shell.theme.dark', Icon: Moon },
];

export function ThemeSwitch() {
  const { t } = useT();
  const { theme, setTheme } = useTheme();
  return (
    <Segmented label={t('shell.theme.label')}>
      {OPTIONS.map(({ value, label, Icon }) => (
        <SegmentedOption key={value} pressed={theme === value} title={t(label)} onClick={() => setTheme(value)}>
          <Icon className="size-3.5" aria-hidden />
          <span className="sr-only">{t(label)}</span>
        </SegmentedOption>
      ))}
    </Segmented>
  );
}
