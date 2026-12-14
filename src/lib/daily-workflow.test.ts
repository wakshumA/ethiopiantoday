import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AIProvider } from '@/lib/ai/provider'
import { runDailyDrafts, type DailyDeps } from './daily-workflow'
import { listDrafts } from './drafts'
import type { NewsItem } from './news'
import type { RateSnapshot, SeriesPoint } from './rate-data'

const pt = (date: string, rate: number): SeriesPoint => ({ date, buying: rate - 1, selling: rate + 1, rate })
const series = [pt('2026-12-07', 160), pt('2026-12-09', 160.5), pt('2026-12-11', 162)]

const official = (over: Partial<RateSnapshot> = {}): RateSnapshot => ({
  kind: 'official',
  rates: [{ code: 'USD', rate: 162, buying: 161, selling: 163 }],
  sourceName: 'NBE',
  sourceUrl: 'https://nbe.gov.et',
  observedAt: '2026-12-11',
  fetchedAt: '2026-12-13T05:30:00Z',
  stale: false,
  changes: {},
  ...over,
})
const parallel: RateSnapshot = { ...official(), kind: 'parallel', rates: [{ code: 'USD', rate: 192.23 }], observedAt: '2026-12-13T05:00:00.000Z' }

const story = (n: number, category: NewsItem['category'] = 'Economy'): NewsItem => ({
  id: `https://e.com/${n}`,
  title: `Story ${n} on the economy`,
  link: `https://e.com/${n}`,
  publishedAt: '2026-12-12T08:00:00.000Z',
  source: 'Capital Ethiopia',
  summary: `Inflation eased to 13.4% in report ${n}.`,
  category,
  relatedIds: [],
})

const RATES_BODY =
  '## What the data shows\nThe NBE weighted average for USD was 162.00 on 2026-12-11, up 1.25% from 160.00 on 2026-12-07 [1]. ' +
  'The reported parallel rate of 192.23 is 18.66% above the NBE figure and the readings are from different dates [2]. ' +
  '## What this does not tell us\nThe data alone does not explain the move over the period [1]. '.repeat(2)
const NEWS_BODY = 'Inflation eased to 13.4% in report 1 according to Capital Ethiopia [1]. '.repeat(5)

function deps(over: Partial<DailyDeps> = {}): DailyDeps {
  const provider: AIProvider = {
    name: 'mock',
    model: 'm',
    generateJSON: async ({ user }: { user: string }) =>
      ({
        title: 'A generated headline for review',
        excerpt: 'A generated description of at least twenty characters.',
        body: user.includes('NBE published') ? RATES_BODY : NEWS_BODY,
        tags: ['birr'],
      }) as never,
  }
  return {
    provider,
    getOfficial: async () => official(),
    getParallel: async () => parallel,
    getSeries: async () => ({ points: series, failedDays: 0 }),
    getNews: async () => [story(1), story(2), story(3, 'Technology')],
    ...over,
  }
}

let dir: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-'))
  process.env.CONTENT_DIR = dir
})
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
  delete process.env.CONTENT_DIR
  delete process.env.AI_DAILY_GENERATION_LIMIT
})

const NOW = Date.parse('2026-12-13T05:30:00Z')

describe('runDailyDrafts', () => {
  it('creates a rates draft and a news digest, both left as drafts for approval', async () => {
    const results = await runDailyDrafts(deps(), NOW)
    expect(results.map((r) => `${r.job}:${r.status}`)).toEqual(['rates:created', 'news:created'])
    const drafts = listDrafts()
    expect(drafts).toHaveLength(2)
    expect(drafts.every((d) => d.status === 'draft')).toBe(true)
    expect(drafts.map((d) => d.idempotencyKey).sort()).toEqual(['news-digest-2026-12-13', 'rates-USD-7d-2026-12-11'])
  })

  it('does not create duplicates when run again', async () => {
    await runDailyDrafts(deps(), NOW)
    const again = await runDailyDrafts(deps(), NOW)
    expect(again.every((r) => r.status === 'skipped')).toBe(true)
    expect(listDrafts()).toHaveLength(2)
  })

  it('skips the rates draft when NBE data is stale or the history is incomplete', async () => {
    const stale = await runDailyDrafts(deps({ getOfficial: async () => official({ stale: true }) }), NOW)
    expect(stale[0]).toMatchObject({ job: 'rates', status: 'skipped' })
    const gappy = await runDailyDrafts(deps({ getSeries: async () => ({ points: series, failedDays: 2 }) }), NOW)
    expect(gappy[0]).toMatchObject({ job: 'rates', status: 'skipped' })
  })

  it('skips the news digest without enough relevant stories', async () => {
    const r = await runDailyDrafts(deps({ getNews: async () => [story(1)] }), NOW)
    expect(r[1]).toMatchObject({ job: 'news', status: 'skipped' })
  })

  it('records a failure without stopping the other job', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let calls = 0
    const base = deps()
    const flaky: AIProvider = {
      ...base.provider,
      generateJSON: async (args) => {
        if (calls++ === 0) throw new Error('provider down')
        return base.provider.generateJSON(args)
      },
    }
    const r = await runDailyDrafts({ ...base, provider: flaky }, NOW)
    expect(r.map((x) => x.status)).toEqual(['failed', 'created'])
  })

  it('respects the daily AI limit', async () => {
    process.env.AI_DAILY_GENERATION_LIMIT = '1'
    const r = await runDailyDrafts(deps(), NOW)
    expect(r.map((x) => x.status)).toEqual(['created', 'skipped'])
    expect(r[1].reason).toMatch(/limit/i)
  })
})
