import { describe, expect, it } from 'vitest'
import { buildTextFragmentUrl, hasTextFragment, normalizeFragmentText } from '../src/utils/textFragment'

describe('buildTextFragmentUrl', () => {
  it('adds a text fragment to a clean page URL', () => {
    const url = buildTextFragmentUrl('https://example.com/article?id=7', { text: 'selected words' })
    expect(url).toBe('https://example.com/article?id=7#:~:text=selected%20words')
  })

  it('includes prefix and suffix context when provided', () => {
    const url = buildTextFragmentUrl('https://en.wikipedia.org/wiki/Cat', {
      text: 'domesticated',
      prefix: 'The cat is a',
      suffix: 'species of',
    })
    expect(url).toContain('#:~:text=')
    expect(url).toContain('The%20cat%20is%20a-,')
    expect(url).toContain(',-species%20of')
    expect(url).toContain('domesticated')
  })

  it('preserves an existing non-fragment hash', () => {
    const url = buildTextFragmentUrl('https://example.com/page#section', { text: 'hello' })
    expect(url).toBe('https://example.com/page#section:~:text=hello')
  })

  it('replaces an existing text fragment directive', () => {
    const url = buildTextFragmentUrl('https://example.com/page#section:~:text=old', { text: 'new' })
    expect(url).toBe('https://example.com/page#section:~:text=new')
  })

  it('collapses whitespace in selection text', () => {
    const url = buildTextFragmentUrl('https://example.com/', { text: '  hello   world \n today  ' })
    expect(url).toBe('https://example.com/#:~:text=hello%20world%20today')
  })

  it('returns null for non-http(s) URLs', () => {
    expect(buildTextFragmentUrl('file:///home/user/secret.html', { text: 'hello' })).toBeNull()
    expect(buildTextFragmentUrl('javascript:alert(1)', { text: 'hello' })).toBeNull()
  })

  it('strips embedded credentials from the URL', () => {
    const url = buildTextFragmentUrl('https://user:pass@example.com/page', { text: 'hello' })
    expect(url).toBe('https://example.com/page#:~:text=hello')
  })

  it('returns a cleaned URL when selection is empty', () => {
    expect(buildTextFragmentUrl('https://example.com/page#x:~:text=old', { text: '   ' })).toBe(
      'https://example.com/page#x'
    )
  })

  it('uses a start,end range for very long selections', () => {
    const start = 'This is the beginning of a long selected passage that keeps going'
    const middle = ' with more filler content '.repeat(20)
    const end = 'and this is the unique ending of the selection'
    const long = `${start}${middle}${end}`
    const url = buildTextFragmentUrl('https://example.com/', { text: long }) ?? ''
    expect(url).toContain('#:~:text=')
    expect(url.length).toBeLessThanOrEqual(2048)
    // start,end form has a comma separating two terms
    expect(url).toMatch(/text=.+,.+/)
  })

  it('falls back to plain URL when fragment would exceed max length', () => {
    const long = 'x'.repeat(3000)
    const url = buildTextFragmentUrl('https://example.com/', { text: long })
    // should fall back to clean URL (or a capped fragment) but never exceed limit
    expect(url === null || url.length <= 2048).toBe(true)
  })
})

describe('normalizeFragmentText', () => {
  it('collapses whitespace and trims', () => {
    expect(normalizeFragmentText('  a\n\t b  c  ')).toBe('a b c')
  })
})

describe('hasTextFragment', () => {
  it('detects text fragment directive', () => {
    expect(hasTextFragment('https://x.com/#:~:text=hi')).toBe(true)
    expect(hasTextFragment('https://x.com/#a:~:text=hi')).toBe(true)
    expect(hasTextFragment('https://x.com/#a')).toBe(false)
  })
})
