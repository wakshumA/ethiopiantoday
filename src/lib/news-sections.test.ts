import { describe, expect, it } from 'vitest'
import type { NewsItem } from './news'
import { NEWS_SECTIONS, filterForSection, getSection } from './news-sections'

function item(partial: Partial<NewsItem>): NewsItem {
  return {
    id: 'x',
    title: 't',
    link: 'https://e.com/x',
    publishedAt: '2026-12-12T00:00:00Z',
    source: 's',
    summary: '',
    category: 'General',
    relatedIds: [],
    ...partial,
  }
}

describe('filterForSection', () => {
  it('filters by category', () => {
    const items = [item({ id: '1', category: 'Economy' }), item({ id: '2', category: 'Business' })]
    expect(filterForSection(items, getSection('economy')!).map((i) => i.id)).toEqual(['1'])
  })

  it('adds keyword matches from other categories to the remittance section', () => {
    const items = [
      item({ id: '1', category: 'Finance' }),
      item({ id: '2', category: 'Economy', title: 'Diaspora remittances rise' }),
      item({ id: '3', category: 'Economy', title: 'Inflation eases' }),
    ]
    expect(filterForSection(items, getSection('remittance')!).map((i) => i.id)).toEqual(['1', '2'])
  })

  it('the news section includes every category', () => {
    const items = [item({ id: '1', category: 'General' }), item({ id: '2', category: 'International' })]
    expect(filterForSection(items, getSection('news')!)).toHaveLength(2)
  })
})

describe('sections', () => {
  it('has unique slugs that do not collide with existing routes', () => {
    const slugs = NEWS_SECTIONS.map((s) => s.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const reserved of ['about', 'blog', 'contact', 'privacy', 'terms', 'admin', 'api']) {
      expect(slugs).not.toContain(reserved)
    }
  })
})
