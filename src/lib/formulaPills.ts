import { sameName } from '../engine/formula';
import type { Factor } from '../engine/types';

/**
 * Where the names stand in a formula, brackets included, by the same reading rules as `parseFormula`: a name in
 * square brackets, or a word that is not a function (a word followed by an opening bracket). Unlike the parser it
 * keeps going past mistakes, so the names stay marked while a formula is half typed. An unclosed bracket is no name.
 */
export function formulaNameSpans(text: string): { name: string; from: number; to: number }[] {
  const spans: { name: string; from: number; to: number }[] = [];
  let pos = 0;
  while (pos < text.length) {
    if (text[pos] === '[') {
      const end = text.indexOf(']', pos + 1);
      if (end < 0) break;
      const raw = text.slice(pos + 1, end);
      if (raw.trim()) spans.push({ name: raw.trim().replace(/\s+/g, ' '), from: pos, to: end + 1 });
      pos = end + 1;
      continue;
    }
    const rest = text.slice(pos);
    const num = /^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(rest);
    if (num) {
      pos += num[0].length;
      continue;
    }
    const word = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(rest);
    if (word) {
      const after = pos + word[0].length;
      if (!/^\s*\(/.test(text.slice(after))) spans.push({ name: word[0], from: pos, to: after });
      pos = after;
      continue;
    }
    pos++;
  }
  return spans;
}

/** The variable a name in a formula stands for, as `bindFormula` finds it: by label, else by id. */
export const factorForName = (factors: Factor[], name: string) =>
  factors.find((f) => sameName(f.label, name)) ?? factors.find((f) => f.id === name);
