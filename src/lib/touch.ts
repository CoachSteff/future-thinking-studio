import { useEffect, useState, useSyncExternalStore } from 'react';

const query = '(pointer: coarse)';
const media = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query) : null);

/** True on a touch screen without a mouse or trackpad, such as an iPad. Follows a keyboard case being attached. */
export function useCoarsePointer() {
  return useSyncExternalStore(
    (onChange) => {
      const m = media();
      m?.addEventListener('change', onChange);
      return () => m?.removeEventListener('change', onChange);
    },
    () => media()?.matches ?? false,
    () => false,
  );
}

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
      // A pinch-zoomed page also shows less, but that is not a keyboard.
      const keyboard = vv.scale < 1.01 && window.innerHeight - vv.height > 120;
      setHeight(keyboard ? Math.round(vv.height) : undefined);
      // While typing, the help boxes step aside so the field and its feedback keep the room (see index.css).
      if (keyboard) document.documentElement.dataset.keyboard = 'up';
      else delete document.documentElement.dataset.keyboard;
      if (keyboard) window.scrollTo(0, 0);
    };
    vv.addEventListener('resize', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      delete document.documentElement.dataset.keyboard;
    };
  }, []);
  // Once the page has shrunk, bring the field into view together with what belongs to it (its feedback below).
  useEffect(() => {
    const el = document.activeElement;
    if (!height || !(el instanceof HTMLElement) || !el.matches('input, textarea, [contenteditable="true"]')) return;
    el.scrollIntoView({ block: 'nearest' });
    const group = el.closest<HTMLElement>('[data-help]');
    const room = group?.parentElement?.closest<HTMLElement>('.overflow-y-auto')?.clientHeight ?? height;
    if (group && group.offsetHeight <= room) group.scrollIntoView({ block: 'nearest' });
  }, [height]);
  return height;
}
