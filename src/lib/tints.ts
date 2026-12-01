import type { FactorTint } from '../engine/types';

/**
 * The pastel palette for variables. `light`/`dark` are the soft card colours; `line`/`lineDark` are deeper
 * shades of the same hue for chart lines, card bars and the dots that travel during a simulation, one for each
 * mode so they read well on both backgrounds. 'none' keeps the neutral card.
 */
const PALETTE: Record<Exclude<FactorTint, 'none'>, { light: string; dark: string; line: string; lineDark: string }> = {
  blue: { light: '#DCEBFA', dark: '#2F4257', line: '#5B9BE0', lineDark: '#86BAF0' },
  teal: { light: '#D3F0E9', dark: '#284842', line: '#3AAB97', lineDark: '#62C9B5' },
  green: { light: '#E0F0D3', dark: '#354530', line: '#77AE52', lineDark: '#9BCD7B' },
  yellow: { light: '#FAF0C6', dark: '#4A4428', line: '#D2A81E', lineDark: '#E6C552' },
  amber: { light: '#FCE3CF', dark: '#4D3A2C', line: '#EB8B47', lineDark: '#F6AA74' },
  coral: { light: '#F9DAD6', dark: '#4E3332', line: '#DE6C66', lineDark: '#F2958F' },
  pink: { light: '#F6DCEB', dark: '#4A3242', line: '#D46FA5', lineDark: '#E99AC5' },
  purple: { light: '#E7E0F7', dark: '#3C3552', line: '#9479DA', lineDark: '#B7A3EE' },
};

/** The card and line colours as plain hex, for files that leave the studio (an exported image). */
export const tintHex = (t: FactorTint | undefined, theme: 'light' | 'dark' = 'light') =>
  t && t !== 'none'
    ? theme === 'dark'
      ? { fill: PALETTE[t].dark, line: PALETTE[t].lineDark }
      : { fill: PALETTE[t].light, line: PALETTE[t].line }
    : undefined;

export const TINTS: FactorTint[] = ['none', 'blue', 'teal', 'green', 'yellow', 'amber', 'coral', 'pink', 'purple'];

export const isTint = (v: unknown): v is FactorTint => TINTS.includes(v as FactorTint);

/** The soft card colour, or undefined for a neutral card. */
export const tintFill = (t: FactorTint | undefined) => (t && t !== 'none' ? `light-dark(${PALETTE[t].light}, ${PALETTE[t].dark})` : undefined);

/**
 * The deeper line and dot colour, or undefined for a neutral variable. Lighter in dark mode so lines and dots
 * stay clearly visible on dark surfaces. Set it as a style (fill, stroke, background), not as an SVG attribute.
 */
export const tintLine = (t: FactorTint | undefined) =>
  t && t !== 'none' ? `light-dark(${PALETTE[t].line}, ${PALETTE[t].lineDark})` : undefined;

/**
 * A lighter version of the card colour for comment boxes: `strength` of the pastel mixed into the plain card
 * surface (0.33 is a third of a variable card's colour).
 */
export const tintWash = (t: FactorTint | undefined, strength = 0.33) => {
  const fill = tintFill(t);
  return fill ? `color-mix(in srgb, ${fill} ${Math.round(strength * 100)}%, var(--color-surface))` : undefined;
};

/** The neutral card's fill, as on the canvas: the plain card surface (light, dark), the same as `--color-surface`. */
export const NEUTRAL_FILL = { light: '#FFFFFF', dark: '#474747' };

/**
 * A variable name drawn as a pill in the card's colour, in the formula field and its list of causes. The colour is
 * a shadow around the text rather than padding, so a pill never moves the letters it sits behind. A neutral card's
 * pill gets a hairline so it still shows on the page colour.
 */
export const pillStyle = (t: FactorTint | undefined) => {
  const fill = tintFill(t);
  return fill
    ? { background: fill, boxShadow: `0 0 0 2px ${fill}` }
    : { background: 'var(--color-surface)', boxShadow: '0 0 0 2px var(--color-surface), 0 0 0 3px var(--color-border-strong)' };
};
