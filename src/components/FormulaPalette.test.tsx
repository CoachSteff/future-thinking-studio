import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CONSTANTS, FUNCTIONS, parseFormula } from '../engine/formula';
import { en, fr, nl } from '../i18n/messages';
import { FormulaPalette, insertSnippet } from './FormulaPalette';

const html = renderToStaticMarkup(<FormulaPalette onInsert={() => {}} />);
const inserts = [...html.matchAll(/data-insert="([^"]*)"/g)].map((m) => m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>'));

describe('The formula window’s buttons', () => {
  it('has a button for every function the engine knows, and for every constant', () => {
    for (const name of [...FUNCTIONS, ...CONSTANTS]) expect(inserts, name).toContain(name);
  });

  it('names every function and constant in plain words, in every language', () => {
    for (const name of [...FUNCTIONS, ...CONSTANTS]) {
      const key = `formula.word.${name}` as keyof typeof nl;
      for (const [lang, messages] of Object.entries({ nl, en, fr })) expect(messages[key]?.trim(), `${lang} ${key}`).toBeTruthy();
    }
  });

  it('has every operator the parser reads', () => {
    for (const op of ['+', '-', '*', '/', '^', '(', ')', ';', '<', '<=', '>', '>=', '=', '<>']) expect(inserts).toContain(op);
  });
});

describe('Inserting at the cursor', () => {
  it('puts a function around the selection, or the cursor between empty brackets', () => {
    expect(insertSnippet('[A] + 1', 0, 3, { before: 'abs(', after: ')' })).toEqual({ text: 'abs([A]) + 1', cursor: 8 });
    expect(insertSnippet('', 0, 0, { before: 'max(', after: ')' })).toEqual({ text: 'max()', cursor: 4 });
  });

  it('spaces operators without doubling spaces that are already there', () => {
    expect(insertSnippet('[A]', 3, 3, { before: ' * ' })).toEqual({ text: '[A] * ', cursor: 6 });
    expect(insertSnippet('[A] ', 4, 4, { before: ' * ' })).toEqual({ text: '[A] * ', cursor: 6 });
    expect(insertSnippet('[A] [B]', 3, 3, { before: ' * ' })).toEqual({ text: '[A] * [B]', cursor: 5 });
  });

  it('builds formulas the engine can read', () => {
    let text = '';
    let at = 0;
    const put = (before: string, after?: string) => ({ text, cursor: at } = insertSnippet(text, at, at, { before, after }));
    put('min(', ')');
    put('2');
    put('; ');
    put('pi');
    at = text.length;
    put(' ^ ');
    put('2');
    expect(text).toBe('min(2; pi) ^ 2');
    expect('kind' in parseFormula(text)).toBe(false);
  });
});
