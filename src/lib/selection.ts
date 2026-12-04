/**
 * The next selection after a click on `id`. A plain click toggles it; with an anchor (Shift-click) every id from
 * the anchor to `id`, in the order shown, takes the state the click gives `id`.
 */
export function selectRange(selected: ReadonlySet<string>, order: readonly string[], id: string, anchor: string | null): Set<string> {
  const next = new Set(selected);
  const on = !selected.has(id);
  const from = anchor === null ? -1 : order.indexOf(anchor);
  const to = order.indexOf(id);
  const ids = from < 0 || to < 0 ? [id] : order.slice(Math.min(from, to), Math.max(from, to) + 1);
  for (const x of ids) {
    if (on) next.add(x);
    else next.delete(x);
  }
  return next;
}
