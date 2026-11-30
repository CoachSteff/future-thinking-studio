import { Fragment, type ReactNode } from 'react';

/**
 * A small markdown renderer for comment boxes. It builds React elements, never HTML strings, so text from a
 * shared model can never inject markup. Supported: headings (#, ##, ###), paragraphs with line breaks,
 * bullet (-, *) and numbered (1.) lists, quotes (>), fenced code blocks (```), **bold**, *italic* or _italic_, ~~strikethrough~~,
 * `code` and [links](https://...). Only http, https and mailto links become links.
 */
export function Markdown({ text }: { text: string }) {
  return <>{blocks(text)}</>;
}

type Block =
  | { kind: 'h'; level: 1 | 2 | 3; text: string }
  | { kind: 'p'; lines: string[] }
  | { kind: 'ul' | 'ol'; items: string[] }
  | { kind: 'quote'; lines: string[] }
  | { kind: 'code'; lines: string[] };

function parse(text: string): Block[] {
  const out: Block[] = [];
  let fence: Block | null = null;
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*```/.test(line)) {
      if (fence) fence = null;
      else out.push((fence = { kind: 'code', lines: [] }));
      continue;
    }
    if (fence?.kind === 'code') {
      fence.lines.push(line);
      continue;
    }
    const last = out.at(-1);
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const quote = /^>\s?(.*)$/.exec(line);
    if (!line.trim()) out.push({ kind: 'p', lines: [] });
    else if (heading) out.push({ kind: 'h', level: heading[1].length as 1 | 2 | 3, text: heading[2] });
    else if (bullet) last?.kind === 'ul' ? last.items.push(bullet[1]) : out.push({ kind: 'ul', items: [bullet[1]] });
    else if (numbered) last?.kind === 'ol' ? last.items.push(numbered[1]) : out.push({ kind: 'ol', items: [numbered[1]] });
    else if (quote) last?.kind === 'quote' ? last.lines.push(quote[1]) : out.push({ kind: 'quote', lines: [quote[1]] });
    else if (last?.kind === 'p') last.lines.push(line);
    else out.push({ kind: 'p', lines: [line] });
  }
  return out.filter((b) => b.kind !== 'p' || b.lines.length > 0);
}

const withBreaks = (lines: string[]) =>
  lines.map((l, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {inline(l)}
    </Fragment>
  ));

function blocks(text: string): ReactNode[] {
  return parse(text).map((b, i) => {
    switch (b.kind) {
      case 'h': {
        const size = b.level === 1 ? 'text-[16px]' : b.level === 2 ? 'text-[14.5px]' : 'text-[13px]';
        return (
          <p key={i} className={`m-0 mb-1 font-semibold leading-snug text-fg ${size}`}>
            {inline(b.text)}
          </p>
        );
      }
      case 'ul':
      case 'ol': {
        const List = b.kind;
        return (
          <List key={i} className={`m-0 mb-1 pl-4 ${b.kind === 'ul' ? 'list-disc' : 'list-decimal'}`}>
            {b.items.map((item, j) => (
              <li key={j}>{inline(item)}</li>
            ))}
          </List>
        );
      }
      case 'code':
        return (
          <pre key={i} className="m-0 mb-1 overflow-x-auto whitespace-pre rounded bg-canvas-alt px-2 py-1.5 text-[0.92em]">
            <code>{b.lines.join('\n')}</code>
          </pre>
        );
      case 'quote':
        return (
          <blockquote key={i} className="m-0 mb-1 border-l-2 border-line-strong pl-2 italic">
            {withBreaks(b.lines)}
          </blockquote>
        );
      default:
        return (
          <p key={i} className="m-0 mb-1 last:mb-0">
            {withBreaks(b.lines)}
          </p>
        );
    }
  });
}

const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*)|(~~[^~]+~~)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(\[[^\]]+\]\([^)\s]+\))/;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let key = 0;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      out.push(rest);
      break;
    }
    if (m.index > 0) out.push(rest.slice(0, m.index));
    const token = m[0];
    if (m[1]) out.push(<code key={key++} className="rounded bg-canvas-alt px-1 text-[0.92em]">{token.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={key++}>{inline(token.slice(2, -2))}</strong>);
    else if (m[3]) out.push(<s key={key++}>{inline(token.slice(2, -2))}</s>);
    else if (m[4]) out.push(<em key={key++}>{inline(token.slice(1, -1))}</em>);
    else {
      const [, label, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token)!;
      out.push(
        /^(https?:|mailto:)/i.test(href) ? (
          <a
            key={key++}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-strong underline underline-offset-2"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {inline(label)}
          </a>
        ) : (
          label
        ),
      );
    }
    rest = rest.slice(m.index + token.length);
  }
  return out;
}
