import { describe, expect, it } from 'vitest'
import { buildNewsItems, canonicalUrl, classify, dedupe, summarize, type RawNewsItem } from './news'

const NOW = Date.parse('2026-12-12T12:00:00Z')

function raw(partial: Partial<RawNewsItem>): RawNewsItem {
  return {
    link: 'https://example.com/a',
    title: 'Ethiopia central bank raises interest rate',
    publishedAt: '2026-12-12T08:00:00Z',
    source: 'Test',
    scope: 'ethiopia',
    ...partial,
  }
}

describe('canonicalUrl', () => {
  it('drops tracking params, fragments and trailing slashes', () => {
    expect(canonicalUrl('https://Example.com/a/?utm_source=x&id=2#top')).toBe('https://example.com/a?id=2')
  })
})

describe('summarize', () => {
  it('strips html, decodes entities and truncates on a word boundary', () => {
    const s = summarize('<p>Birr &amp; <b>dollar</b> ' + 'word '.repeat(100) + '</p>', 50)
    expect(s.startsWith('Birr & dollar word')).toBe(true)
    expect(s.length).toBeLessThanOrEqual(51)
    expect(s.endsWith('…')).toBe(true)
  })
})

describe('classify', () => {
  it('assigns categories from keywords', () => {
    expect(classify('NBE changes interest rate for banks', '', 'ethiopia')).toBe('Finance')
    expect(classify('New housing project in Addis', 'real estate developer', 'ethiopia')).toBe('Real Estate')
    expect(classify('Local festival held', '', 'ethiopia')).toBe('General')
    expect(classify('Something happened', '', 'africa')).toBe('International')
  })
})

describe('dedupe', () => {
  it('removes same URL, same title and near-identical titles', () => {
    const out = dedupe([
      { link: 'https://a.com/x', title: 'Ethiopia raises fuel prices for December' },
      { link: 'https://a.com/x/?utm_source=t', title: 'Different title entirely here' },
      { link: 'https://b.com/y', title: 'Ethiopia raises fuel prices for December!' },
      { link: 'https://c.com/z', title: 'Ethiopia raises fuel prices in December' },
      { link: 'https://d.com/w', title: 'Parliament approves new budget proposal' },
    ])
    expect(out.map((i) => i.link)).toEqual(['https://a.com/x', 'https://d.com/w'])
  })
})

describe('buildNewsItems', () => {
  it('keeps Ethiopian-outlet items and Ethiopia-relevant foreign items only', () => {
    const items = buildNewsItems(
      [
        raw({ link: 'https://e.com/1', title: 'Local bank launches mobile money' }),
        raw({ link: 'https://f.com/2', title: 'Nigeria passport data breach', scope: 'africa' }),
        raw({ link: 'https://f.com/3', title: 'IMF reviews Ethiopia reform programme', scope: 'africa' }),
      ],
      NOW
    )
    expect(items.map((i) => i.link).sort()).toEqual(['https://e.com/1', 'https://f.com/3'])
  })

  it('drops invalid dates, future dates and stale items', () => {
    const items = buildNewsItems(
      [
        raw({ link: 'https://e.com/1', publishedAt: 'not a date' }),
        raw({ link: 'https://e.com/2', publishedAt: '2026-12-20T00:00:00Z' }),
        raw({ link: 'https://e.com/3', publishedAt: '2026-11-01T00:00:00Z' }),
        raw({ link: 'https://e.com/4', title: 'Fresh story about the economy' }),
      ],
      NOW
    )
    expect(items.map((i) => i.link)).toEqual(['https://e.com/4'])
  })

  it('prefers the Ethiopian outlet when the same story is duplicated', () => {
    const items = buildNewsItems(
      [
        raw({ link: 'https://f.com/1', title: 'Ethiopia raises fuel prices for December', scope: 'africa', source: 'BBC' }),
        raw({ link: 'https://e.com/1', title: 'Ethiopia raises fuel prices for December', source: 'Capital' }),
      ],
      NOW
    )
    expect(items).toHaveLength(1)
    expect(items[0].source).toBe('Capital')
  })

  it('links related stories', () => {
    const items = buildNewsItems(
      [
        raw({ link: 'https://e.com/1', title: 'National Bank devalues birr against dollar' }),
        raw({ link: 'https://e.com/2', title: 'Importers react as birr slides against dollar' }),
      ],
      NOW
    )
    expect(items[0].relatedIds).toHaveLength(1)
  })
})
