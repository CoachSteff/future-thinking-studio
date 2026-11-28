/**
 * A small ICU MessageFormat subset, enough for the Studio: `{name}` interpolation, `{n, plural, =0 {…} one {…}
 * other {…}}` with `#`, and `{x, select, a {…} other {…}}`. Branches nest. Apostrophes are plain text (no ICU
 * quoting), so French "l'article" needs no escaping; literal braces are not supported.
 */

export type Params = Record<string, string | number | null | undefined>

type Node =
  | string
  | { kind: 'hash' }
  | { kind: 'arg'; name: string }
  | { kind: 'plural' | 'select'; name: string; options: Record<string, Node[]> }

const cache = new Map<string, Node[]>()

export function parse(src: string): Node[] {
  const hit = cache.get(src)
  if (hit) return hit
  let i = 0
  const fail = (why: string) => new Error(`ICU message "${src}" at ${i}: ${why}`)
  const ws = () => {
    while (i < src.length && /\s/.test(src[i] as string)) i++
  }
  const until = (stop: string) => {
    const start = i
    while (i < src.length && !stop.includes(src[i] as string)) i++
    return src.slice(start, i).trim()
  }
  const nodes = (inPlural: boolean, nested: boolean): Node[] => {
    const out: Node[] = []
    let text = ''
    const flush = () => {
      if (text) out.push(text)
      text = ''
    }
    while (i < src.length) {
      const c = src[i] as string
      if (c === '{') {
        flush()
        i++
        out.push(arg(inPlural))
      } else if (c === '}') {
        if (!nested) throw fail('unexpected }')
        break
      } else if (c === '#' && inPlural) {
        flush()
        out.push({ kind: 'hash' })
        i++
      } else {
        text += c
        i++
      }
    }
    flush()
    return out
  }
  const arg = (inPlural: boolean): Node => {
    const name = until(',}')
    if (!name) throw fail('empty argument')
    if (src[i] === '}') {
      i++
      return { kind: 'arg', name }
    }
    i++ // the comma
    const type = until(',}')
    if (type !== 'plural' && type !== 'select') throw fail(`unknown type "${type}"`)
    if (src[i] !== ',') throw fail('missing options')
    i++
    const options: Record<string, Node[]> = {}
    for (;;) {
      ws()
      if (i >= src.length) throw fail('unclosed argument')
      if (src[i] === '}') {
        i++
        break
      }
      const key = until('{')
      if (src[i] !== '{' || !key) throw fail('bad option')
      i++
      options[key] = nodes(type === 'plural' || inPlural, true)
      if (src[i] !== '}') throw fail('unclosed option')
      i++
    }
    if (!options.other) throw fail('an "other" option is required')
    return { kind: type, name, options }
  }
  const out = nodes(false, false)
  cache.set(src, out)
  return out
}

/** The argument names a message uses, from its parse tree (option text in a branch is not an argument). */
export function argNames(src: string): string[] {
  const out = new Set<string>()
  const walk = (list: Node[]) => {
    for (const n of list) {
      if (typeof n === 'string' || n.kind === 'hash') continue
      out.add(n.name)
      if (n.kind !== 'arg') for (const branch of Object.values(n.options)) walk(branch)
    }
  }
  walk(parse(src))
  return [...out].sort()
}

const plurals = new Map<string, Intl.PluralRules>()
const numbers = new Map<string, Intl.NumberFormat>()

const pluralRules = (locale: string) => {
  let r = plurals.get(locale)
  if (!r) {
    r = new Intl.PluralRules(locale)
    plurals.set(locale, r)
  }
  return r
}
const numberFormat = (locale: string) => {
  let f = numbers.get(locale)
  if (!f) {
    f = new Intl.NumberFormat(locale)
    numbers.set(locale, f)
  }
  return f
}

const show = (v: Params[string], locale: string) =>
  v === null || v === undefined ? '' : typeof v === 'number' ? numberFormat(locale).format(v) : v

function render(list: Node[], params: Params, locale: string, hash: number | undefined): string {
  let out = ''
  for (const n of list) {
    if (typeof n === 'string') out += n
    else if (n.kind === 'hash') out += hash === undefined ? '#' : numberFormat(locale).format(hash)
    else if (n.kind === 'arg') out += show(params[n.name], locale)
    else if (n.kind === 'plural') {
      const v = Number(params[n.name] ?? 0)
      const branch = n.options[`=${v}`] ?? n.options[pluralRules(locale).select(v)] ?? n.options.other ?? []
      out += render(branch, params, locale, v)
    } else {
      const branch = n.options[String(params[n.name])] ?? n.options.other ?? []
      out += render(branch, params, locale, hash)
    }
  }
  return out
}

/** Formats one message. `locale` is a BCP 47 tag (nl-BE, en-GB, fr-BE) for the plural rules and the numbers. */
export function formatMessage(message: string, params: Params = {}, locale = 'nl-BE'): string {
  return render(parse(message), params, locale, undefined)
}
