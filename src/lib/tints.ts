import type { FactorTint } from '../engine/types';

/**
 * The pastel palette for variables. `fill` is the soft card colour (light and dark mode); `line` is a deeper
 * shade of the same hue for chart lines, card bars and the dots that travel during a simulation, readable on
 * both backgrounds. 'none' keeps the neutral card.
 */
const PALETTE: Record<Exclude<FactorTint, 'none'>, { light: string; dark: string; line: string }> = {
  blue: { light: '#DCEBFA', dark: '#2F4257', line: '#5B9BE0' },
  teal: { light: '#D3F0E9', dark: '#284842', line: '#3AAB97' },
  green: { light: '#E0F0D3', dark: '#354530', line: '#77AE52' },
  yellow: { light: '#FAF0C6', dark: '#4A4428', line: '#D2A81E' },
  amber: { light: '#FCE3CF', dark: '#4D3A2C', line: '#EB8B47' },
  coral: { light: '#F9DAD6', dark: '#4E3332', line: '#DE6C66' },
  pink: { light: '#F6DCEB', dark: '#4A3242', line: '#D46FA5' },
  purple: { light: '#E7E0F7', dark: '#3C3552', line: '#9479DA' },
};

export const TINTS: FactorTint[] = ['none', 'blue', 'teal', 'green', 'yellow', 'amber', 'coral', 'pink', 'purple'];

export const isTint = (v: unknown): v is FactorTint => TINTS.includes(v as FactorTint);

/** The soft card colour, or undefined for a neutral card. */
export const tintFill = (t: FactorTint | undefined) => (t && t !== 'none' ? `light-dark(${PALETTE[t].light}, ${PALETTE[t].dark})` : undefined);

/** The deeper line and dot colour, or undefined for a neutral variable. */
export const tintLine = (t: FactorTint | undefined) => (t && t !== 'none' ? PALETTE[t].line : undefined);

/**
 * A lighter version of the card colour for comment boxes: `strength` of the pastel mixed into the plain card
 * surface (0.33 is a third of a variable card's colour).
 */
export const tintWash = (t: FactorTint | undefined, strength = 0.33) => {
  const fill = tintFill(t);
  return fill ? `color-mix(in srgb, ${fill} ${Math.round(strength * 100)}%, var(--color-surface))` : undefined;
};
