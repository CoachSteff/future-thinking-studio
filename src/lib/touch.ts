import { useEffect, useState, useSyncExternalStore } from 'react';

const media = (query: string) => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query) : null);

function useMedia(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const m = media(query);
      m?.addEventListener('change', onChange);
      return () => m?.removeEventListener('change', onChange);
    },
    () => media(query)?.matches ?? false,
    () => false,
  );
}

/** True on a touch screen without a mouse or trackpad, such as an iPad. Follows a keyboard case being attached. */
export const useCoarsePointer = () => useMedia('(pointer: coarse)');

/**
 * A phone on its side, or any screen too short to stack a help panel under the content (B-098). The same query as
 * the `.short-row` rules in index.css; tall narrow screens never match.
 */
export const SHORT_LANDSCAPE = '(max-height: 480px) and (orientation: landscape)';
export const useShortLandscape = () => useMedia(SHORT_LANDSCAPE);

/**
 * The height left above the on-screen keyboard, or undefined while no keyboard is up. Safari on an iPad keeps the
 * page full height and slides it up under the keyboard, which hides the top bar and whatever sits below the
 * field; following the visible part instead lets panels shrink and keeps the field and its feedback in view.
 */
export function useKeyboardHeight() {
  const [height, setHeight] = useState<number | undefined>(undefined);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const sync = () => {
      // A pinch-zoomed page also shows less, but that is not a keyboard. Safari briefly reports a shrunk
      // innerHeight while it scrolls a field into view, so the layout viewport's clientHeight is the measure.
      const keyboard = vv.scale < 1.01 && document.documentElement.clientHeight - vv.height > 120;
      setHeight(keyboard ? Math.round(vv.height) : undefined);
      // While typing, the help boxes step aside so the field and its feedback keep the room (see index.css).
      if (keyboard) document.documentElement.dataset.keyboard = 'up';
      else delete document.documentElement.dataset.keyboard;
      // Safari also scrolls the page, once the keyboard is up, to bring a low field above it; the app has
      // already shrunk to the visible height, so the page stays put.
      if (keyboard && (window.scrollY || window.scrollX)) window.scrollTo(0, 0);
    };
    vv.addEventListener('resize', sync);
    window.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      window.removeEventListener('scroll', sync);
      delete document.documentElement.dataset.keyboard;
    };
  }, []);
  // Once the page has shrunk, bring the field into view together with what belongs to it (its feedback below).
  useEffect(() => {
    const el = document.activeElement;
    if (!height || !(el instanceof HTMLElement) || !el.matches('input, textarea, [contenteditable="true"]')) return;
    el.scrollIntoView({ block: 'nearest' });
    const group = el.closest<HTMLElement>('[data-help]');
    const panel = group?.parentElement?.closest<HTMLElement>('.overflow-y-auto');
    const room = panel?.clientHeight ?? height;
    if (group && group.offsetHeight <= room) group.scrollIntoView({ block: 'nearest' });
    // Too little room for both (iPad landscape): the field goes to the top of its panel, with as much of its
    // feedback as fits below it. Only the panel scrolls; the rest of the page stays where it is.
    else if (group && panel) panel.scrollTop += el.getBoundingClientRect().top - panel.getBoundingClientRect().top - 8;
  }, [height]);
  return height;
}
