// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  findAndRevealTextFragment,
  installTextFragmentArrival,
  parseTextFragment,
  revealTextFragmentFromUrl,
} from '../src/content/scrollToTextFragment'

describe('parseTextFragment', () => {
  it('parses a simple text fragment', () => {
    expect(parseTextFragment('#:~:text=hello%20world')).toEqual({ textStart: 'hello world' })
  })

  it('parses prefix, start/end, and suffix', () => {
    expect(parseTextFragment('#:~:text=before-,hello,world,-after')).toEqual({
      prefix: 'before',
      textStart: 'hello',
      textEnd: 'world',
      suffix: 'after',
    })
  })

  it('returns null when no text directive exists', () => {
    expect(parseTextFragment('#section')).toBeNull()
    expect(parseTextFragment('')).toBeNull()
  })
})

describe('findAndRevealTextFragment', () => {
  it('finds and scrolls to matching text', () => {
    document.body.innerHTML = '<main><p>Intro</p><p>The quick brown fox jumps over the lazy dog.</p></main>'
    // jsdom doesn't implement scrollIntoView
    Element.prototype.scrollIntoView = () => {}

    const ok = findAndRevealTextFragment('#:~:text=quick%20brown%20fox')
    expect(ok).toBe(true)
  })

  it('returns false when text is missing', () => {
    document.body.innerHTML = '<p>Nothing here</p>'
    Element.prototype.scrollIntoView = () => {}
    expect(findAndRevealTextFragment('#:~:text=missing%20text')).toBe(false)
  })
})

describe('parseTextFragment edge cases', () => {
  it('ignores directives without a text value', () => {
    expect(parseTextFragment('#:~:selector=a')).toBeNull()
    expect(parseTextFragment('#:~:text=')).toBeNull()
    expect(parseTextFragment('#:~:text=%20')).toBeNull()
  })

  it('keeps raw terms that cannot be percent-decoded', () => {
    expect(parseTextFragment('#:~:text=100%')).toEqual({ textStart: '100%' })
  })

  it('drops empty prefix/suffix and accepts input without a leading #', () => {
    expect(parseTextFragment(':~:text=%20-,word,-%20')).toEqual({ textStart: 'word' })
  })
})

describe('findAndRevealTextFragment matching', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = () => {}
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
    document.documentElement.querySelector('div[data-keep-notes-highlight]')?.remove()
    vi.unstubAllGlobals()
  })

  it('returns false for an invalid fragment or an empty document', () => {
    document.body.innerHTML = '<p>text</p>'
    expect(findAndRevealTextFragment('#nothing')).toBe(false)
    document.body.innerHTML = ''
    expect(findAndRevealTextFragment('#:~:text=text')).toBe(false)
  })

  it('skips script, style, hidden extension root and blank nodes', () => {
    document.body.innerHTML =
      '<script>secret</script><style>secret</style><div id="keep-notes-extension-root">secret</div><p>   </p><p>visible</p>'
    expect(findAndRevealTextFragment('#:~:text=secret')).toBe(false)
    expect(findAndRevealTextFragment('#:~:text=visible')).toBe(true)
  })

  it('matches a text range using start and end terms', () => {
    document.body.innerHTML = '<p>alpha beta gamma delta epsilon</p>'
    expect(findAndRevealTextFragment('#:~:text=beta,delta')).toBe(true)
    expect(findAndRevealTextFragment('#:~:text=beta,zeta')).toBe(false)
  })

  it('uses prefix and suffix context to choose between matches', () => {
    document.body.innerHTML = '<p>one cat here. two cat there.</p>'
    expect(findAndRevealTextFragment('#:~:text=two-,cat')).toBe(true)
    expect(findAndRevealTextFragment('#:~:text=nope-,cat')).toBe(false)
    expect(findAndRevealTextFragment('#:~:text=cat,-there')).toBe(true)
    expect(findAndRevealTextFragment('#:~:text=cat,-nowhere')).toBe(false)
  })

  it('matches text spread across elements and whitespace', () => {
    document.body.innerHTML = '<p>hello   <b>big</b>\n world</p>'
    expect(findAndRevealTextFragment('#:~:text=hello%20big')).toBe(true)
  })

  it('uses the CSS Custom Highlight API when available and clears it', () => {
    const set = vi.fn()
    const del = vi.fn()
    vi.stubGlobal('CSS', { highlights: { set, delete: del } })
    vi.stubGlobal('Highlight', class {})
    document.body.innerHTML = '<p>highlight me</p>'
    expect(findAndRevealTextFragment('#:~:text=highlight')).toBe(true)
    expect(set).toHaveBeenCalledTimes(1)
    expect(document.getElementById('keep-notes-text-fragment-style')).not.toBeNull()
    vi.advanceTimersByTime(4000)
    expect(del).toHaveBeenCalled()
    // second call reuses the injected style
    expect(findAndRevealTextFragment('#:~:text=highlight')).toBe(true)
    expect(document.querySelectorAll('#keep-notes-text-fragment-style')).toHaveLength(1)
  })

  it('falls back to an overlay when the highlight API throws', () => {
    vi.stubGlobal('CSS', { highlights: { set: () => { throw new Error('no') }, delete: () => {} } })
    vi.stubGlobal('Highlight', class {})
    document.body.innerHTML = '<p>fallback text</p>'
    const rangeProto = Range.prototype as unknown as { getBoundingClientRect?: () => DOMRect }
    const original = rangeProto.getBoundingClientRect
    rangeProto.getBoundingClientRect = () =>
      ({ left: 10, top: 20, width: 100, height: 20 }) as DOMRect
    try {
      expect(findAndRevealTextFragment('#:~:text=fallback')).toBe(true)
      const overlay = document.querySelector<HTMLElement>('[data-keep-notes-highlight]')
      expect(overlay).not.toBeNull()
      vi.advanceTimersByTime(4000)
      expect(overlay?.style.opacity).toBe('0')
      vi.advanceTimersByTime(400)
      expect(document.querySelector('[data-keep-notes-highlight]')).toBeNull()
    } finally {
      rangeProto.getBoundingClientRect = original
    }
  })

  it('creates no overlay when the range has no size', () => {
    document.body.innerHTML = '<p>zero size</p>'
    const rangeProto = Range.prototype as unknown as { getBoundingClientRect?: () => DOMRect }
    const original = rangeProto.getBoundingClientRect
    rangeProto.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0 }) as DOMRect
    try {
      expect(findAndRevealTextFragment('#:~:text=zero')).toBe(true)
      expect(document.querySelector('[data-keep-notes-highlight]')).toBeNull()
    } finally {
      rangeProto.getBoundingClientRect = original
    }
  })
})

describe('revealTextFragmentFromUrl', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = () => {}
    document.body.innerHTML = '<p>reveal this text</p>'
  })

  it('reveals fragments for the current page only', () => {
    const base = globalThis.location.href.split('#')[0]
    expect(revealTextFragmentFromUrl(`${base}#:~:text=reveal`)).toBe(true)
    expect(revealTextFragmentFromUrl('https://other.example/#:~:text=reveal')).toBe(false)
    expect(revealTextFragmentFromUrl(`${base}?q=1#:~:text=reveal`)).toBe(false)
    expect(revealTextFragmentFromUrl(`${new URL(base).origin}/other-path#:~:text=reveal`)).toBe(false)
  })

  it('returns false for unparsable input', () => {
    expect(revealTextFragmentFromUrl('http://[bad')).toBe(false)
  })
})

describe('installTextFragmentArrival', () => {
  let scrollIntoView: ReturnType<typeof vi.fn>

  beforeEach(() => {
    scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView as unknown as typeof Element.prototype.scrollIntoView
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    globalThis.location.hash = ''
    document.body.innerHTML = ''
  })

  it('does nothing without a text fragment in the URL', () => {
    globalThis.location.hash = ''
    const cleanup = installTextFragmentArrival()
    expect(typeof cleanup).toBe('function')
    cleanup()
  })

  it('reveals immediately when the text is present', () => {
    document.body.innerHTML = '<p>already here</p>'
    globalThis.location.hash = '#:~:text=already'
    installTextFragmentArrival()()
    expect(scrollIntoView).toHaveBeenCalled()
  })

  it('retries until late content appears', () => {
    document.body.innerHTML = '<p>placeholder</p>'
    globalThis.location.hash = '#:~:text=late%20arrival'
    const cleanup = installTextFragmentArrival()
    vi.advanceTimersByTime(500)
    expect(scrollIntoView).not.toHaveBeenCalled()
    document.body.innerHTML = '<p>late arrival</p>'
    vi.advanceTimersByTime(300)
    expect(scrollIntoView).toHaveBeenCalled()
    cleanup()
  })

  it('gives up after the timeout', () => {
    document.body.innerHTML = '<p>nothing</p>'
    globalThis.location.hash = '#:~:text=never%20found'
    const cleanup = installTextFragmentArrival()
    vi.advanceTimersByTime(9000)
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    cleanup()
  })
})
