import { describe, expect, it } from 'vitest'
import type { AIProvider } from '@/lib/ai/provider'
import { validationFor } from './article-generator'
import type { NewsItem } from './news'
import { buildAnalysisPrompt, buildRateFacts, generateRateAnalysisDraft, pickContextNews, RATE_ANALYSIS_DISCLOSURE } from './rate-analysis'
import type { RateSnapshot, SeriesPoint } from './rate-data'
import { renderPublishedContent } from './article-generator'

const pt = (date: string, rate: number): SeriesPoint => ({ date, buying: rate - 1, selling: rate + 1, rate })
const series = [pt('2026-12-01', 160), pt('2026-12-04', 158), pt('2026-12-11', 162)]

const official: RateSnapshot = {
  kind: 'official',
  rates: [{ code: 'USD', rate: 162, buying: 161, selling: 163 }],
  sourceName: 'NBE',
  sourceUrl: 'https://nbe.gov.et',
  observedAt: '2026-12-11',
  fetchedAt: '2026-12-13T10:00:00Z',
  stale: false,
  changes: { USD: { daily: { previousDate: '2026-12-10', previousRate: 161, percent: 0.62 } } },
}

const parallel: RateSnapshot = {
  kind: 'parallel',
  rates: [{ code: 'USD', rate: 192.23 }],
  sourceName: 'ethioblackmarket.com',
  sourceUrl: 'https://ethioblackmarket.com',
  observedAt: '2026-12-13T11:32:42.000Z',
  fetchedAt: '2026-12-13T12:00:00Z',
  stale: false,
  changes: {},
}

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

const input = { code: 'USD', days: 30, series, official, parallel, news: [news('Birr weakens as importers seek forex', 'Demand for foreign currency rose.'), news('Festival opens')] }

describe('buildRateFacts', () => {
  it('writes out the figures the AI may cite, with dates', () => {
    const f = buildRateFacts(input)
    expect(f.sources[0].source).toBe('National Bank of Ethiopia')
    expect(f.sourceTexts[0]).toContain('Latest published day 2026-12-11: buying 161.00, selling 163.00, weighted average 162.00')
    expect(f.sourceTexts[0]).toContain('Change in weighted average from 2026-12-01 to 2026-12-11: 1.25%')
    expect(f.sourceTexts[0]).toContain('Change versus previous published day 2026-12-10: 0.62%')
  })

  it('computes the official/parallel gap in code and flags the date mismatch', () => {
    const f = buildRateFacts(input)
    expect(f.sourceTexts[1]).toContain('30.23 ETB (18.66%) above the NBE rate')
    expect(f.sourceTexts[1]).toContain('different dates')
    expect(f.sources[1].url).toBe('https://ethioblackmarket.com')
  })

  it('marks an old parallel reading and omits the parallel source when unavailable', () => {
    expect(buildRateFacts({ ...input, parallel: { ...parallel, stale: true } }).sourceTexts[1]).toContain('more than 24 hours old')
    const none = buildRateFacts({ ...input, parallel: { ...parallel, rates: [], observedAt: null } })
    expect(none.sources.some((s) => s.source.includes('ethioblackmarket'))).toBe(false)
  })

  it('only attaches news that is about the currency or economy', () => {
    expect(pickContextNews(input.news).map((n) => n.title)).toEqual(['Birr weakens as importers seek forex'])
  })

  it('refuses to build facts without NBE data', () => {
    expect(() => buildRateFacts({ ...input, series: [] })).toThrow()
  })
})

describe('generateRateAnalysisDraft', () => {
  const body = (extra = '') =>
    '## What the data shows\nThe NBE weighted average for USD was 162.00 on 2026-12-11, up 1.25% from 160.00 on 2026-12-01 [1]. ' +
    'The lowest weighted average in the period was 158.00 on 2026-12-04 [1]. ' +
    '## Official and parallel rates\nA third party reported a parallel rate of 192.23 on 2026-12-13, which is 18.66% above the NBE figure, although the readings are from different dates [2]. ' +
    '## What outlets report\nCapital Ethiopia reports that demand for foreign currency rose [3]. ' +
    '## What this does not tell us\nThe data alone does not explain every move in the period [1]. ' + extra

  const provider = (b: string): AIProvider => ({
    name: 'mock',
    model: 'm',
    generateJSON: async () => ({ title: 'USD rose against the Birr in December', excerpt: 'NBE rates and reports show a modest rise over the period.', body: b, tags: ['birr'] }) as never,
  })

  it('creates a draft that passes the number checks when it sticks to the facts', async () => {
    const d = await generateRateAnalysisDraft(input, provider(body()))
    expect(d.category).toBe('Exchange Rates')
    expect(d.sources).toHaveLength(3)
    expect(validationFor(d).untracedNumbers).toEqual([])
    expect(validationFor(d).publishable).toBe(true)
  })

  it('flags a number the model invented', async () => {
    const d = await generateRateAnalysisDraft(input, provider(body('Analysts expect 175.5 by January [1].')))
    expect(validationFor(d).untracedNumbers).toContain('175.5')
    expect(validationFor(d).publishable).toBe(false)
  })

  it('also checks figures in the title and description', async () => {
    const p: AIProvider = {
      name: 'mock',
      model: 'm',
      generateJSON: async () =>
        ({ title: 'USD rose against the Birr in December', excerpt: 'The parallel market quoted a 19% premium on the latest day.', body: body(), tags: [] }) as never,
    }
    const d = await generateRateAnalysisDraft(input, p)
    expect(validationFor(d).untracedNumbers).toContain('19%')
    expect(validationFor(d).publishable).toBe(false)
  })

  it('publishes with the analysis-specific disclosure', async () => {
    const d = await generateRateAnalysisDraft(input, provider(body()))
    const out = renderPublishedContent(d)
    expect(out).toContain(RATE_ANALYSIS_DISCLOSURE)
    expect(out).toContain('not a forecast')
  })

  it('sends numbered sources to the model', () => {
    const prompt = buildAnalysisPrompt(buildRateFacts(input))
    expect(prompt).toContain('[1] National Bank of Ethiopia')
    expect(prompt).toContain('[3] Capital Ethiopia')
  })
})
