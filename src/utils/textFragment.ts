import { MAX_LINK_URL_LENGTH } from './noteLimits'

export interface SelectionDetails {
  text: string
  /** Short text immediately before the selection, used to disambiguate matches. */
  prefix?: string
  /** Short text immediately after the selection, used to disambiguate matches. */
  suffix?: string
}

const MAX_CONTEXT_CHARS = 32
const MAX_TEXT_TERM_CHARS = 200
const MIN_END_TERM_CHARS = 20

/** Collapses whitespace so a selection copied from DOM text matches page text reliably. */
export function normalizeFragmentText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function trimToWordBoundary(value: string, side: 'start' | 'end'): string {
  if (value.length <= MAX_CONTEXT_CHARS) return value
  if (side === 'end') {
    const cut = value.slice(0, MAX_CONTEXT_CHARS)
    const space = cut.lastIndexOf(' ')
    return (space > 8 ? cut.slice(0, space) : cut).trim()
  }
  const cut = value.slice(value.length - MAX_CONTEXT_CHARS)
  const space = cut.indexOf(' ')
  return (space >= 0 && space < cut.length - 8 ? cut.slice(space + 1) : cut).trim()
}

function normalizeContext(value: string | undefined, side: 'start' | 'end'): string {
  const normalized = normalizeFragmentText(value ?? '')
  if (!normalized) return ''
  return trimToWordBoundary(normalized, side)
}

/**
 * Percent-encodes a text-fragment term. encodeURIComponent is safe here; browsers
 * also accept %20 for spaces. Characters with meaning in the directive (- , &) are
 * encoded, which is correct for term content.
 */
function encodeTerm(value: string): string {
  return encodeURIComponent(value)
}

function splitLongText(text: string): { start: string; end: string } | null {
  const words = text.split(' ').filter(Boolean)
  if (words.length < 4) return null

  let start = ''
  for (const word of words) {
    const next = start ? `${start} ${word}` : word
    if (next.length > MAX_TEXT_TERM_CHARS) break
    start = next
  }

  let end = ''
  for (let index = words.length - 1; index >= 0; index -= 1) {
    const word = words[index]
    const next = end ? `${word} ${end}` : word
    if (next.length > MAX_TEXT_TERM_CHARS) break
    end = next
  }

  if (!start || !end || start === end) return null
  if (end.length < MIN_END_TERM_CHARS) return null
  // Ensure the end term actually comes after the start term.
  const startEnd = text.indexOf(start) + start.length
  const endStart = text.lastIndexOf(end)
  if (endStart <= startEnd) return null
  return { start, end }
}

function buildTextDirective(selection: SelectionDetails): string | null {
  const text = normalizeFragmentText(selection.text)
  if (!text) return null

  const prefix = normalizeContext(selection.prefix, 'start')
  const suffix = normalizeContext(selection.suffix, 'end')

  let term: string
  if (text.length <= MAX_TEXT_TERM_CHARS) {
    term = encodeTerm(text)
  } else {
    const range = splitLongText(text)
    if (!range) {
      term = encodeTerm(text.slice(0, MAX_TEXT_TERM_CHARS).trim())
    } else {
      term = `${encodeTerm(range.start)},${encodeTerm(range.end)}`
    }
  }

  const prefixPart = prefix ? `${encodeTerm(prefix)}-,` : ''
  const suffixPart = suffix ? `,-${encodeTerm(suffix)}` : ''
  return `:~:text=${prefixPart}${term}${suffixPart}`
}

function stripTextDirective(hash: string): string {
  if (!hash) return ''
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (!raw) return ''

  // Text directive may appear as "#:~:text=..." or "#section:~:text=..."
  const directiveIndex = raw.indexOf(':~:')
  if (directiveIndex === -1) return raw

  const before = raw.slice(0, directiveIndex).replace(/&$/, '')
  const after = raw.slice(directiveIndex + 3) // after ':~:'
  // Remove only the text=... directive; keep other directives if present.
  const kept = after
    .split('&')
    .filter((part) => part.length > 0 && !part.startsWith('text='))
  const directiveRest = kept.length > 0 ? `:~:${kept.join('&')}` : ''
  const merged = `${before}${directiveRest}`
  return merged === ':~:' ? '' : merged
}

/**
 * Returns a URL pointing at `selection` inside `pageUrl` using a Text Fragment.
 * Falls back to a cleaned page URL (or null) when a fragment cannot be built.
 */
export function buildTextFragmentUrl(pageUrl: string, selection: SelectionDetails): string | null {
  let url: URL
  try {
    url = new URL(pageUrl)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null

  // Never copy embedded credentials into stored notes.
  url.username = ''
  url.password = ''

  const baseHash = stripTextDirective(url.hash)
  const directive = buildTextDirective(selection)
  if (!directive) {
    url.hash = baseHash ? `#${baseHash}` : ''
    const clean = url.href
    return clean.length <= MAX_LINK_URL_LENGTH ? clean : null
  }

  url.hash = ''
  const base = url.href.endsWith('#') ? url.href.slice(0, -1) : url.href
  const withHash = (value: string): string => (value ? `${base}#${value}` : base)

  const hash = baseHash ? `${baseHash}${directive}` : directive
  const full = withHash(hash)
  if (full.length <= MAX_LINK_URL_LENGTH) return full

  // If prefix/suffix made it too long, retry without them.
  const termOnly = buildTextDirective({ text: selection.text })
  if (!termOnly) return null
  const compactHash = baseHash ? `${baseHash}${termOnly}` : termOnly
  const compact = withHash(compactHash)
  if (compact.length <= MAX_LINK_URL_LENGTH) return compact

  // Last resort: clean URL without fragment.
  const fallback = withHash(baseHash)
  return fallback.length <= MAX_LINK_URL_LENGTH ? fallback : null
}

/** True when the URL contains a text fragment directive. */
export function hasTextFragment(url: string): boolean {
  try {
    return new URL(url).hash.includes(':~:text=')
  } catch {
    return url.includes(':~:text=')
  }
}
