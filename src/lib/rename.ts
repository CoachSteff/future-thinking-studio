/** What an in-place rename saves: the trimmed entry, or null when it is empty or unchanged (the old name stays). */
export function renamed(entry: string, previous: string): string | null {
  const next = entry.trim();
  return next === '' || next === previous ? null : next;
}
