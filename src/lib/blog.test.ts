import { describe, expect, it } from 'vitest'
import { escapeXml, renderMarkdown } from './blog'

describe('renderMarkdown', () => {
  it('renders markdown headings and lists', () => {
    const html = renderMarkdown('## Title\n\n- a\n- b')
    expect(html).toContain('<h2>Title</h2>')
    expect(html).toContain('<li>a</li>')
  })

  it('strips scripts, event handlers and javascript: links', () => {
    const html = renderMarkdown(
      '<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n[x](javascript:alert(1))'
    )
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toMatch(/onerror/i)
    expect(html).not.toMatch(/javascript:/i)
  })

  it('adds rel to external links', () => {
    expect(renderMarkdown('[a](https://example.com)')).toContain('rel="noopener noreferrer"')
  })
})

describe('escapeXml', () => {
  it('escapes reserved characters', () => {
    expect(escapeXml(`<a href="x">&'`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&apos;')
  })
})
