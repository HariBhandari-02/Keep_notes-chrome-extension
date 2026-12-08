// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { parseTextFragment, findAndRevealTextFragment } from '../src/content/scrollToTextFragment'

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
