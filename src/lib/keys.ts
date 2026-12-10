/** True when a key press is meant for a text field, so canvas shortcuts leave it alone. */
export const isTyping = (e: Event) =>
  (e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]') != null;

/** Elements that answer Space themselves: native controls, and widgets whose role promises they do (WCAG 2.1.1). */
const CONTROLS = [
  'button', 'input', 'select', 'textarea', 'a[href]', 'summary',
  '[contenteditable=""]', '[contenteditable="true"]', '[contenteditable="plaintext-only"]',
  ...['button', 'radio', 'checkbox', 'switch', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'slider', 'option', 'link'].map((r) => `[role="${r}"]`),
].join(', ');

/** True when a key press lands on an interactive control, so a page-wide shortcut leaves the key to it. */
export const isOnControl = (e: Event) => (e.target as HTMLElement | null)?.closest?.(CONTROLS) != null;
