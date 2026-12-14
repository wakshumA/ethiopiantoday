import { getAIProvider, type AIProvider } from '@/lib/ai/provider'
import { generateDraft } from '@/lib/article-generator'
import { dailyAiLimitReached, findDraftByKey, saveDraft } from '@/lib/drafts'
import type { NewsItem } from '@/lib/news'
import { getNews } from '@/lib/news-server'
import { generateRateAnalysisDraft } from '@/lib/rate-analysis'
import { getNbeSeries, getOfficialSnapshot, getParallelSnapshot, type RateSnapshot, type SeriesPoint } from '@/lib/rate-data'

export type DailyDeps = {
  provider: AIProvider
  getOfficial: () => Promise<RateSnapshot>
  getParallel: () => Promise<RateSnapshot>
  getSeries: (code: string, days: number) => Promise<{ points: SeriesPoint[]; failedDays: number }>
  getNews: () => Promise<NewsItem[]>
}

export type DailyResult = {
  job: 'rates' | 'news'
  status: 'created' | 'skipped' | 'failed'
  draftId?: string
  reason?: string
}

const NEWS_DIGEST_CATEGORIES = ['Economy', 'Finance', 'Business', 'Investment']

export function defaultDailyDeps(): DailyDeps {
  return {
    provider: getAIProvider(),
    getOfficial: () => getOfficialSnapshot(),
    getParallel: () => getParallelSnapshot(),
    getSeries: (code, days) => getNbeSeries(code, days),
    getNews: () => getNews(),
  }
}

async function ratesJob(deps: DailyDeps): Promise<DailyResult> {
  const official = await deps.getOfficial()
  if (official.stale || !official.observedAt) {
    return { job: 'rates', status: 'skipped', reason: 'No fresh NBE rates' }
  }

  // One draft per NBE publication date, however many times the job runs.
  const key = `rates-USD-7d-${official.observedAt}`
  const existing = findDraftByKey(key)
  if (existing) return { job: 'rates', status: 'skipped', draftId: existing.id, reason: 'Already generated for this NBE date' }
  if (dailyAiLimitReached() !== null) return { job: 'rates', status: 'skipped', reason: 'Daily AI limit reached' }

  const [{ points, failedDays }, parallel, news] = await Promise.all([deps.getSeries('USD', 7), deps.getParallel(), deps.getNews()])
  if (failedDays > 0 || points.length < 3) {
    return { job: 'rates', status: 'skipped', reason: 'NBE history incomplete; will retry on the next run' }
  }

  const draft = await generateRateAnalysisDraft({ code: 'USD', days: 7, series: points, official, parallel, news }, deps.provider)
  return { job: 'rates', status: 'created', draftId: saveDraft({ ...draft, idempotencyKey: key }).id }
}

async function newsJob(deps: DailyDeps, now: number): Promise<DailyResult> {
  const key = `news-digest-${new Date(now).toISOString().slice(0, 10)}`
  const existing = findDraftByKey(key)
  if (existing) return { job: 'news', status: 'skipped', draftId: existing.id, reason: 'Already generated today' }

  const items = (await deps.getNews()).filter((n) => NEWS_DIGEST_CATEGORIES.includes(n.category)).slice(0, 4)
  if (items.length < 2) return { job: 'news', status: 'skipped', reason: 'Not enough economy and business stories' }
  if (dailyAiLimitReached() !== null) return { job: 'news', status: 'skipped', reason: 'Daily AI limit reached' }

  const draft = await generateDraft(items, deps.provider)
  return { job: 'news', status: 'created', draftId: saveDraft({ ...draft, idempotencyKey: key }).id }
}

// Every job only creates a draft; a person approves and publishes from the admin studio.
export async function runDailyDrafts(deps: DailyDeps, now = Date.now()): Promise<DailyResult[]> {
  const results: DailyResult[] = []
  for (const [job, run] of [
    ['rates', () => ratesJob(deps)],
    ['news', () => newsJob(deps, now)],
  ] as const) {
    try {
      results.push(await run())
    } catch (e) {
      console.error(`[Daily] ${job} job failed:`, e instanceof Error ? e.message : e)
      results.push({ job, status: 'failed', reason: 'Generation failed' })
    }
  }
  return results
}
