/**
 * One namespace of the catalogue, in all three languages. NL is the source: its keys are the type, and EN and FR
 * must have exactly those keys, so a missing or an extra key fails `tsc`.
 */
export function defineMessages<const N extends Record<string, string>>(m: {
  nl: N
  en: { [K in keyof N]: string }
  fr: { [K in keyof N]: string }
}) {
  return m
}
