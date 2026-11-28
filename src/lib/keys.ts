/** True when a key press is meant for a text field, so canvas shortcuts leave it alone. */
export const isTyping = (e: KeyboardEvent) =>
  (e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]') != null;
