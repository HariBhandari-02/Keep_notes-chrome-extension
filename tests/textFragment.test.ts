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

describe('buildTextFragmentUrl long selections and fallbacks', () => {
  const words = (n: number, prefix = 'word') =>
    Array.from({ length: n }, (_, i) => `${prefix}${i}`).join(' ')

  it('splits very long selections into start and end terms', () => {
    const text = words(80)
    const url = buildTextFragmentUrl('https://example.com/', { text }) ?? ''
    const directive = url.split('#:~:text=')[1]
    expect(directive).toContain(',')
    expect(directive.startsWith('word0')).toBe(true)
    expect(directive.endsWith('word79')).toBe(true)
  })

  it('truncates long selections that cannot be split into two terms', () => {
    const text = 'x'.repeat(500)
    const url = buildTextFragmentUrl('https://example.com/', { text }) ?? ''
    expect(url.split('#:~:text=')[1]).toBe('x'.repeat(200))
  })

  it('truncates when the end term would be too short or overlap', () => {
    const short = `${words(30)} a b c d`
    const url = buildTextFragmentUrl('https://example.com/', { text: `${'y'.repeat(190)} ${short}` }) ?? ''
    expect(url).toContain('#:~:text=')
  })

  it('trims long prefix and suffix context at word boundaries', () => {
    const url = buildTextFragmentUrl('https://example.com/', {
      text: 'target',
      prefix: 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda',
      suffix: 'one two three four five six seven eight nine ten eleven twelve',
    }) ?? ''
    expect(url).toContain('-,target,-')
    expect(decodeURIComponent(url)).not.toContain('alpha beta')
    expect(decodeURIComponent(url)).not.toContain('twelve')
  })

  it('trims context without spaces by hard cutting', () => {
    const url = buildTextFragmentUrl('https://example.com/', {
      text: 'target',
      prefix: 'p'.repeat(60),
      suffix: 's'.repeat(60),
    }) ?? ''
    expect(url).toContain(`${'p'.repeat(32)}-,target,-${'s'.repeat(32)}`)
  })

  it('returns a clean URL when the selection is empty', () => {
    expect(buildTextFragmentUrl('https://u:p@example.com/a#top', { text: '   ' })).toBe(
      'https://example.com/a#top'
    )
    expect(buildTextFragmentUrl('https://example.com/a', { text: '' })).toBe('https://example.com/a')
  })

  it('drops the text directive from a URL that only had one', () => {
    expect(buildTextFragmentUrl('https://example.com/a#:~:text=old', { text: '' })).toBe(
      'https://example.com/a'
    )
  })

  it('keeps other fragment directives', () => {
    expect(buildTextFragmentUrl('https://example.com/a#:~:foo=1&text=old', { text: 'new' })).toBe(
      'https://example.com/a#:~:foo=1:~:text=new'
    )
  })

  it('falls back when the URL is too long', () => {
    const longPath = '/' + 'a'.repeat(1900)
    const withContext = buildTextFragmentUrl(`https://example.com${longPath}`, {
      text: 'hello world',
      prefix: 'some prefix words',
      suffix: 'some suffix words',
    })
    expect(withContext === null || withContext.length <= 2048).toBe(true)

    const huge = buildTextFragmentUrl(`https://example.com/${'a'.repeat(5000)}`, { text: 'hello' })
    expect(huge).toBeNull()
    expect(buildTextFragmentUrl(`https://example.com/${'a'.repeat(5000)}`, { text: '' })).toBeNull()
  })

  it('reports invalid URLs', () => {
    expect(buildTextFragmentUrl('not a url', { text: 'x' })).toBeNull()
    expect(hasTextFragment('not a url :~:text=x')).toBe(true)
    expect(hasTextFragment('not a url')).toBe(false)
    expect(hasTextFragment('https://a.com/#:~:text=x')).toBe(true)
  })
})
