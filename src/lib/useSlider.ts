import { useEffect, useRef, useState } from 'react';

/**
 * A range slider over 0..`scale` that shows its value live while dragging and records one undo step when let
 * go, also when the pointer is released outside the slider. Spread the returned props on `<input type="range">`
 * with min 0..100 (positions are percent of `scale`); show `draft` in the label.
 */
export function useSlider(value: number, commit: (v: number) => void, scale = 1) {
  const [draft, setDraft] = useState(value);
  const latest = useRef({ draft: value, value, commit });
  latest.current = { draft, value, commit };
  useEffect(() => setDraft(value), [value]);

  const finish = () => {
    const { draft: d, value: v, commit: c } = latest.current;
    if (d !== v) c(d);
  };
  useEffect(() => () => window.removeEventListener('pointerup', finish), []);

  return {
    draft,
    props: {
      value: Math.round((draft / scale) * 100),
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        const d = (Number(e.currentTarget.value) / 100) * scale;
        latest.current.draft = d;
        setDraft(d);
      },
      onPointerDown: () => window.addEventListener('pointerup', finish, { once: true }),
      onKeyUp: finish,
      onBlur: finish,
    },
  };
}
