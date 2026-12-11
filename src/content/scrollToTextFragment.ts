/** Non-destructive "jump to text" for pages where the extension is mounted. */

interface ParsedTextFragment {
  prefix?: string
  textStart: string
  textEnd?: string
  suffix?: string
}

const HIGHLIGHT_NAME = 'keep-notes-text-fragment'
const HIGHLIGHT_DURATION_MS = 4000
const RETRY_TIMEOUT_MS = 8000
const RETRY_INTERVAL_MS = 250

function decodeTerm(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function parseTextFragment(hash: string): ParsedTextFragment | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  const idx = raw.indexOf(':~:')
  if (idx === -1) return null
  const directives = raw.slice(idx + 3).split('&')
  const textDirective = directives.find((part) => part.startsWith('text='))
  if (!textDirective) return null

  const value = textDirective.slice('text='.length)
  if (!value) return null

  let prefix: string | undefined
  let suffix: string | undefined
  let body = value

  const suffixSplit = body.split(',-')
  if (suffixSplit.length > 1) {
    suffix = decodeTerm(suffixSplit.slice(1).join(',-')).trim() || undefined
    body = suffixSplit[0]
  }

  const prefixSplit = body.split('-,')
  if (prefixSplit.length > 1) {
    prefix = decodeTerm(prefixSplit[0]).trim() || undefined
    body = prefixSplit.slice(1).join('-,')
  }

  const [startRaw, endRaw, ...rest] = body.split(',')
  if (!startRaw || rest.length > 0) {
    // malformed (too many commas) - best effort: treat whole body as start
  }
  const textStart = decodeTerm(startRaw ?? '').trim()
  const textEnd = endRaw ? decodeTerm(endRaw).trim() : undefined
  if (!textStart) return null
  return { prefix, textStart, textEnd: textEnd || undefined, suffix }
}

interface TextNodeEntry {
  node: Text
  start: number
  end: number
}

function collectTextNodes(root: Node): { entries: TextNodeEntry[]; text: string } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement
      if (!parent) return NodeFilter.FILTER_REJECT
      const tag = parent.tagName.toLowerCase()
      if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'textarea') {
        return NodeFilter.FILTER_REJECT
      }
      // Skip our own panel host.
      if (parent.closest('#keep-notes-extension-root')) return NodeFilter.FILTER_REJECT
      if (!(node.nodeValue ?? '').trim()) return NodeFilter.FILTER_REJECT
      return NodeFilter.FILTER_ACCEPT
    },
  })

  const entries: TextNodeEntry[] = []
  let text = ''
  let current: Node | null = walker.nextNode()
  while (current) {
    const value = current.nodeValue ?? ''
    const start = text.length
    text += value
    entries.push({ node: current as Text, start, end: text.length })
    current = walker.nextNode()
  }
  return { entries, text }
}

function normalizeForMatch(value: string): { normalized: string; map: number[] } {
  // Map normalized string indices back to original indices.
  const map: number[] = []
  let normalized = ''
  let lastWasSpace = true
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i]
    const isSpace = /\s/.test(ch)
    if (isSpace) {
      if (!lastWasSpace && normalized.length > 0) {
        normalized += ' '
        map.push(i)
        lastWasSpace = true
      }
      continue
    }
    normalized += ch
    map.push(i)
    lastWasSpace = false
  }
  // trim end
  while (normalized.endsWith(' ')) {
    normalized = normalized.slice(0, -1)
    map.pop()
  }
  // trim start
  let startTrim = 0
  while (startTrim < normalized.length && normalized[startTrim] === ' ') startTrim += 1
  if (startTrim > 0) {
    return { normalized: normalized.slice(startTrim), map: map.slice(startTrim) }
  }
  return { normalized, map }
}

function indexToRange(entries: TextNodeEntry[], start: number, end: number): Range | null {
  let startNode: Text | null = null
  let startOffset = 0
  let endNode: Text | null = null
  let endOffset = 0

  for (const entry of entries) {
    if (!startNode && start >= entry.start && start < entry.end) {
      startNode = entry.node
      startOffset = start - entry.start
    }
    if (end > entry.start && end <= entry.end) {
      endNode = entry.node
      endOffset = end - entry.start
      break
    }
  }

  if (!startNode || !endNode) return null
  try {
    const range = document.createRange()
    range.setStart(startNode, Math.min(startOffset, startNode.nodeValue?.length ?? 0))
    range.setEnd(endNode, Math.min(endOffset, endNode.nodeValue?.length ?? 0))
    return range
  } catch {
    return null
  }
}

function normalizeNeedle(value: string | undefined): string {
  return value ? normalizeForMatch(value).normalized.toLowerCase() : ''
}

/** Resolves the end of a match that starts at `pos`, or null when the end term is missing. */
function resolveMatchEnd(haystack: string, pos: number, needleStart: string, needleEnd: string): number | null {
  const startMatchEnd = pos + needleStart.length
  if (!needleEnd) return startMatchEnd
  const endPos = haystack.indexOf(needleEnd, startMatchEnd)
  return endPos === -1 ? null : endPos + needleEnd.length
}

/** Checks the optional prefix/suffix context that must surround a candidate match. */
function contextMatches(haystack: string, start: number, end: number, prefix: string, suffix: string): boolean {
  if (prefix) {
    const before = haystack.slice(Math.max(0, start - prefix.length - 20), start)
    if (!before.includes(prefix)) return false
  }
  if (suffix) {
    const after = haystack.slice(end, Math.min(haystack.length, end + suffix.length + 20))
    if (!after.includes(suffix)) return false
  }
  return true
}

function findMatch(text: string, fragment: ParsedTextFragment): { start: number; end: number } | null {
  const norm = normalizeForMatch(text)
  const haystack = norm.normalized.toLowerCase()
  const needleStart = normalizeNeedle(fragment.textStart)
  if (!needleStart) return null
  const needleEnd = normalizeNeedle(fragment.textEnd)
  const prefix = normalizeNeedle(fragment.prefix)
  const suffix = normalizeNeedle(fragment.suffix)

  let from = 0
  while (from < haystack.length) {
    const pos = haystack.indexOf(needleStart, from)
    if (pos === -1) return null

    const matchEnd = resolveMatchEnd(haystack, pos, needleStart, needleEnd)
    if (matchEnd === null) return null

    // Map normalized positions back to original text indices.
    const origStart = norm.map[pos]
    if (contextMatches(haystack, pos, matchEnd, prefix, suffix) && origStart !== undefined) {
      const origEndIndex = matchEnd - 1
      const origEnd = origEndIndex < norm.map.length ? norm.map[origEndIndex] + 1 : text.length
      return { start: origStart, end: origEnd }
    }
    from = pos + 1
  }
  return null
}

function applyHighlight(range: Range): () => void {
  // Prefer CSS Custom Highlight API (non-destructive, no DOM mutation).
  const HighlightCtor = (globalThis as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight
  const cssHighlights = typeof CSS === 'undefined'
    ? undefined
    : (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
  if (HighlightCtor && cssHighlights) {
    try {
      const highlight = new HighlightCtor(range.cloneRange())
      cssHighlights.set(HIGHLIGHT_NAME, highlight)
      // Inject style once for the highlight.
      const styleId = 'keep-notes-text-fragment-style'
      if (!document.getElementById(styleId)) {
        const style = document.createElement('style')
        style.id = styleId
        style.textContent = `::highlight(${HIGHLIGHT_NAME}) { background-color: #fef08a; color: inherit; }`
        document.documentElement.appendChild(style)
      }
      return () => {
        try {
          cssHighlights.delete(HIGHLIGHT_NAME)
        } catch {
          // ignore
        }
      }
    } catch {
      // fall through
    }
  }

  // Fallback: temporary overlay box (non-destructive to page content).
  const rect = typeof range.getBoundingClientRect === 'function'
    ? range.getBoundingClientRect()
    : null
  if (!rect || (rect.width === 0 && rect.height === 0)) return () => {}
  const overlay = document.createElement('div')
  overlay.dataset.keepNotesHighlight = ''
  overlay.style.cssText = [
    'position:fixed',
    `left:${Math.max(0, rect.left - 2)}px`,
    `top:${Math.max(0, rect.top - 2)}px`,
    `width:${Math.max(0, rect.width + 4)}px`,
    `height:${Math.max(0, rect.height + 4)}px`,
    'background:rgba(254,240,138,0.6)',
    'border-radius:2px',
    'pointer-events:none',
    'z-index:2147483646',
    'transition:opacity 300ms ease',
  ].join(';')
  document.documentElement.appendChild(overlay)
  return () => {
    overlay.style.opacity = '0'
    setTimeout(() => overlay.remove(), 350)
  }
}

function scrollToRange(range: Range): void {
  const el = range.startContainer.nodeType === Node.ELEMENT_NODE
    ? (range.startContainer as Element)
    : range.startContainer.parentElement
  el?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
}

export function findAndRevealTextFragment(hash: string): boolean {
  const fragment = parseTextFragment(hash)
  if (!fragment) return false

  const { entries, text } = collectTextNodes(document.body)
  if (!entries.length) return false
  const match = findMatch(text, fragment)
  if (!match) return false

  const range = indexToRange(entries, match.start, match.end)
  if (!range) return false

  scrollToRange(range)
  const clear = applyHighlight(range)
  setTimeout(clear, HIGHLIGHT_DURATION_MS)
  return true
}

export function revealTextFragmentFromUrl(url: string): boolean {
  try {
    const parsed = new URL(url, globalThis.location?.href)
    if (parsed.origin !== globalThis.location?.origin) return false
    if (parsed.pathname !== globalThis.location?.pathname) return false
    if (parsed.search !== globalThis.location?.search) return false
    return findAndRevealTextFragment(parsed.hash)
  } catch {
    return false
  }
}

/**
 * Attempt to reveal a text fragment on arrival. Retries for dynamic/SPA pages
 * where content may load late. Returns a cleanup function.
 */
export function installTextFragmentArrival(): () => void {
  const hash = globalThis.location?.hash ?? ''
  if (!hash.includes(':~:text=')) return () => {}

  let done = false
  let observer: MutationObserver | null = null
  let timer: ReturnType<typeof setInterval> | null = null
  let timeout: ReturnType<typeof setTimeout> | null = null

  const cleanup = () => {
    if (observer) { observer.disconnect(); observer = null }
    if (timer) { clearInterval(timer); timer = null }
    if (timeout) { clearTimeout(timeout); timeout = null }
  }

  const tryReveal = () => {
    if (done) return
    if (findAndRevealTextFragment(globalThis.location?.hash ?? '')) {
      done = true
      cleanup()
    }
  }

  // Try immediately, then on mutations/ticks, then give up.
  tryReveal()
  if (done) return () => {}

  observer = new MutationObserver(() => tryReveal())
  observer.observe(document.body, { childList: true, subtree: true, characterData: true })
  timer = setInterval(tryReveal, RETRY_INTERVAL_MS)
  timeout = setTimeout(() => { done = true; cleanup() }, RETRY_TIMEOUT_MS)

  return () => { done = true; cleanup() }
}
