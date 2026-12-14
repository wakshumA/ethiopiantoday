import { describe, expect, it } from 'vitest'
import type { AIProvider } from '@/lib/ai/provider'
import { renderPublishedContent, validationFor } from './article-generator'
import { ECONOMY_DISCLOSURE, buildEconomyFacts, buildEconomyPrompt, generateEconomyDraft, pickIndicatorNews } from './economy-analysis'
import { getIndicator, type Series } from './economy'
import type { NewsItem } from './news'

const inflation = getIndicator('inflation')!
const reserves = getIndicator('reserves')!

const series = (vals: number[], endYear = 2025): Series => ({
  points: vals.map((value, i) => ({ year: endYear - vals.length + 1 + i, value })),
  lastUpdated: '2026-11-11',
  fetchedAt: '2026-12-13T10:00:00.000Z',
})

const news = (title: string, summary = ''): NewsItem => ({
  id: title,
  title,
  link: `https://e.com/${encodeURIComponent(title)}`,
  publishedAt: '2026-12-12T08:00:00.000Z',
  source: 'Capital Ethiopia',
  summary,
  category: 'Economy',
  relatedIds: [],
})

const infl = series([33.9, 30.2, 26.8, 23.9, 15.8, 13.2, 17.8, 20.2, 19.9, 15.1, 13.8, 12.4])

describe('buildEconomyFacts', () => {
  it('lists the latest ten years with computed figures and the source', () => {
    const f = buildEconomyFacts(inflation, infl, [])
    expect(f.sources[0].source).toBe('World Bank, World Development Indicators')
    expect(f.sources[0].url).toContain('FP.CPI.TOTL.ZG')
    const t = f.sourceTexts[0]
    expect(t).toContain('2025: 12.4%.')
    expect(t).not.toContain('2015:')
    expect(t).toContain('Change from 2024 to 2025: -1.4 percentage points.')
    expect(t).toContain('Highest in this period: 26.8% in 2016')
  })

  it('writes money values in the units the page shows', () => {
    const f = buildEconomyFacts(reserves, series([1e9, 2e9, 3.5e9]), [])
    expect(f.sourceTexts[0]).toContain('US$3.50 billion')
    expect(f.sourceTexts[0]).toContain('Change from 2023 to 2025: +250%.')
  })

  it('refuses a series that is too short', () => {
    expect(() => buildEconomyFacts(inflation, series([1]), [])).toThrow()
  })
})

describe('pickIndicatorNews', () => {
  it('needs both the topic and Ethiopia', () => {
    const items = [
      news('Ethiopia inflation slows in November'),
      news('Ghana inflation rises'),
      news('Ethiopia opens new airport'),
    ]
    expect(pickIndicatorNews(inflation, items).map((n) => n.title)).toEqual(['Ethiopia inflation slows in November'])
  })
})

describe('generateEconomyDraft', () => {
  const body = (extra = '') =>
    '## What this measures\nInflation is how much consumer prices rose compared with the previous year [1]. ' +
    '## What the data shows\nIn 2025 it was 12.4%, down 1.4 percentage points from 2024 [1]. ' +
    'The highest value in this period was 26.8% in 2016 [1]. ' +
    '## What this does not tell us\nThe data alone does not explain why prices moved [1]. ' + extra

  const provider = (b: string): AIProvider => ({
    name: 'mock',
    model: 'm',
    generateJSON: async () => ({ title: 'Ethiopian inflation has eased in recent years', excerpt: 'World Bank data show prices rising more slowly.', body: b, tags: ['inflation'] }) as never,
  })

  it('passes the number checks when it sticks to the facts, with the right category and disclosure', async () => {
    const d = await generateEconomyDraft(inflation, infl, [], provider(body()))
    expect(d.category).toBe('Economic News')
    expect(validationFor(d).publishable).toBe(true)
    expect(renderPublishedContent(d)).toContain(ECONOMY_DISCLOSURE)
  })

  it('flags an invented number', async () => {
    const d = await generateEconomyDraft(inflation, infl, [], provider(body('Analysts expect 9.5% next year [1].')))
    expect(validationFor(d).untracedNumbers).toContain('9.5%')
    expect(validationFor(d).publishable).toBe(false)
  })

  it('sends numbered sources to the model', () => {
    const prompt = buildEconomyPrompt(buildEconomyFacts(inflation, infl, [news('Ethiopia inflation slows')]))
    expect(prompt).toContain('[1] World Bank')
    expect(prompt).toContain('[2] Capital Ethiopia')
  })
})
