import { describe, expect, it } from 'vitest';
import { renamed } from './rename';

describe('renamed', () => {
  it('saves a new name, trimmed', () => {
    expect(renamed('  Growth  ', 'Old')).toBe('Growth');
  });
  it('keeps the previous name for an empty entry', () => {
    expect(renamed('', 'Old')).toBeNull();
    expect(renamed('   ', 'Old')).toBeNull();
    expect(renamed('', '')).toBeNull();
  });
  it('changes nothing when the name is the same', () => {
    expect(renamed('Old ', 'Old')).toBeNull();
  });
  it('names a model that had no title', () => {
    expect(renamed('First', '')).toBe('First');
  });
});

describe('the title field', () => {
  it('has an accessible name and a hint in NL, EN and FR', async () => {
    const { en, fr, nl } = await import('../i18n/messages');
    for (const cat of [nl, en, fr] as Record<string, string>[]) {
      expect(cat['shell.title.rename']?.trim()).toBeTruthy();
      expect(cat['shell.title.rename.hint']?.trim()).toBeTruthy();
    }
    expect(new Set([nl, en, fr].map((c) => (c as Record<string, string>)['shell.title.rename'])).size).toBe(3);
  });
});
