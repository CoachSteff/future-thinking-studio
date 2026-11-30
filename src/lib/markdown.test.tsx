import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Markdown } from './markdown';

const html = (text: string) => renderToStaticMarkup(<Markdown text={text} />);

describe('Comment markdown', () => {
  it('renders headings, emphasis, code, lists and quotes', () => {
    const out = html('# Title\n**bold** and *italic* and ~~gone~~ and `x`\n\n- one\n- two\n\n1. first\n> said');
    expect(out).toContain('Title</p>');
    expect(out).toContain('<strong>bold</strong>');
    expect(out).toContain('<em>italic</em>');
    expect(out).toContain('<s>gone</s>');
    expect(out).toMatch(/<code[^>]*>x<\/code>/);
    expect(out).toMatch(/<ul[^>]*><li>one<\/li><li>two<\/li><\/ul>/);
    expect(out).toMatch(/<ol[^>]*><li>first<\/li><\/ol>/);
    expect(out).toMatch(/<blockquote[^>]*>said<\/blockquote>/);
  });

  it('keeps a fenced code block as it is, markup and all', () => {
    const out = html('Before\n```\n**not bold**\n  <b>x</b>\n```\nAfter');
    expect(out).toMatch(/<pre[^>]*><code>\*\*not bold\*\*\n  &lt;b&gt;x&lt;\/b&gt;<\/code><\/pre>/);
    expect(out).toContain('After</p>');
  });

  it('keeps line breaks inside a paragraph', () => {
    expect(html('a\nb')).toMatch(/a<br\/>b/);
  });

  it('only links http, https and mailto, and never lets markup through', () => {
    expect(html('[site](https://coachsteff.live)')).toContain('href="https://coachsteff.live"');
    expect(html('[bad](javascript:alert(1))')).not.toContain('href');
    expect(html('<script>alert(1)</script>')).not.toContain('<script>');
    expect(html('<img src=x onerror=alert(1)>')).not.toContain('<img');
  });
});
