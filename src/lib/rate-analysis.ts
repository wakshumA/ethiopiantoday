import type { AIProvider } from '@/lib/ai/provider'
import { GeneratedArticleSchema } from '@/lib/article-generator'
import type { SourceRef } from '@/lib/article-validation'
import { newDraftId, type Draft } from '@/lib/drafts'
import { canonicalUrl, type NewsItem } from '@/lib/news'
import {
  NBE_SOURCE,
  PARALLEL_SOURCE,
  pctChange,
  type RateSnapshot,
  type SeriesPoint,
  buildSeriesStats,
} from '@/lib/rate-data'

export const RATE_ANALYSIS_DISCLOSURE =
  'This analysis was drafted with AI from National Bank of Ethiopia published rates, a third-party report of parallel-market rates and the news sources listed above, and reviewed by an editor. It describes past data, is not a forecast and is not financial advice.'

export type RateAnalysisInput = {
  code: string
  days: number
  series: SeriesPoint[]
  official: RateSnapshot
  parallel: RateSnapshot
  news: NewsItem[]
}

export type RateFacts = { sources: SourceRef[]; sourceTexts: string[] }

// Kept narrow: broader terms such as "IMF" pull in stories about other countries.
const CONTEXT_RE = /\b(birr|exchange rates?|forex|foreign (?:currency|exchange)|national bank of ethiopia|nbe|devalu\w*)\b/i

export function pickContextNews(items: NewsItem[], limit = 3): NewsItem[] {
  return items.filter((i) => CONTEXT_RE.test(`${i.title} ${i.summary}`)).slice(0, limit)
}

const fmt = (n: number) => n.toFixed(2)

// Every figure the AI may use is written out here, so the numbers it cites can be traced to a source.
export function buildRateFacts(input: RateAnalysisInput): RateFacts {
  const { code, days, series, official, parallel, news } = input
  const stats = buildSeriesStats(series)
  if (!stats) throw new Error('No NBE data for this currency and period')

  const sources: SourceRef[] = []
  const sourceTexts: string[] = []

  const lines = [
    `${code}/ETB, NBE published rates, ${days}-day window from ${stats.first.date} to ${stats.last.date}.`,
    `First published day ${stats.first.date}: buying ${fmt(stats.first.buying)}, selling ${fmt(stats.first.selling)}, weighted average ${fmt(stats.first.rate)}.`,
    `Latest published day ${stats.last.date}: buying ${fmt(stats.last.buying)}, selling ${fmt(stats.last.selling)}, weighted average ${fmt(stats.last.rate)}.`,
    `Lowest weighted average ${fmt(stats.min.rate)} on ${stats.min.date}. Highest weighted average ${fmt(stats.max.rate)} on ${stats.max.date}.`,
    `Change in weighted average from ${stats.first.date} to ${stats.last.date}: ${stats.changePercent}%.`,
    `Number of published days in the window: ${series.length}.`,
  ]
  const ch = official.changes[code]
  if (ch?.daily) lines.push(`Change versus previous published day ${ch.daily.previousDate}: ${ch.daily.percent}%.`)
  if (ch?.weekly) lines.push(`Change versus ${ch.weekly.previousDate}: ${ch.weekly.percent}%.`)

  sources.push({
    title: `NBE published exchange rates for ${code}, ${stats.first.date} to ${stats.last.date}`,
    url: NBE_SOURCE.url,
    source: NBE_SOURCE.name,
    publishedAt: `${stats.last.date}T00:00:00.000Z`,
  })
  sourceTexts.push(lines.join('\n'))

  const par = parallel.rates.find((r) => r.code === code)
  const off = official.rates.find((r) => r.code === code)
  if (par && parallel.observedAt) {
    const plines = [`Parallel-market ${code}/ETB rate reported by ethioblackmarket.com at ${parallel.observedAt}: ${fmt(par.rate)}.`]
    if (off && official.observedAt) {
      const gap = Math.round((par.rate - off.rate) * 100) / 100
      plines.push(
        `NBE weighted average for ${official.observedAt}: ${fmt(off.rate)}. The reported parallel rate is ${gap} ETB (${pctChange(par.rate, off.rate)}%) above the NBE rate. The two readings are from different dates.`
      )
    }
    if (parallel.stale) plines.push('This parallel-market reading is more than 24 hours old.')
    sources.push({
      title: `Reported parallel-market rate for ${code}`,
      url: PARALLEL_SOURCE.url,
      source: PARALLEL_SOURCE.name,
      publishedAt: parallel.observedAt,
    })
    sourceTexts.push(plines.join('\n'))
  }

  for (const item of pickContextNews(news)) {
    sources.push({ title: item.title, url: canonicalUrl(item.link), source: item.source, publishedAt: item.publishedAt })
    sourceTexts.push(`${item.title}\n${item.summary}`)
  }

  return { sources, sourceTexts }
}

const SYSTEM_PROMPT = `You write short explanatory analysis of Ethiopian Birr exchange-rate movements for a finance website.
You receive numbered sources: [1] is official National Bank of Ethiopia (NBE) data, an optional source is a third-party report of parallel-market rates, and any others are news items.
Rules:
- Use ONLY the facts and numbers in the sources. Never add figures, dates, causes or events from memory.
- Copy numbers exactly as written in the sources; do not round or recompute them. Use plain ASCII hyphens in dates and numbers.
- The title and excerpt must not contain any numbers or percentages; describe direction and size in words.
- Put a citation marker like [1] after every sentence that states a fact or number.
- Describe what the data shows (direction, size, period). Explain a cause ONLY if a news source states it, and attribute it ("Capital Ethiopia reports ... [3]"). Otherwise say the data alone does not explain why.
- Keep official NBE rates and reported parallel-market rates clearly separate. The parallel figure is a third-party report, not an official or verified rate, and its date differs from the NBE date.
- Do not predict future rates, give advice or say what people should do. Describe only the past.
- Use these Markdown headings: "## What the data shows", "## Official and parallel rates" (only if a parallel source exists), "## What outlets report" (only if news sources exist), "## What this does not tell us".
- 250-450 words. No heading called "Sources".
Respond with JSON: {"title": string, "excerpt": string (max 160 chars), "body": string, "tags": string[]}.`

export function buildAnalysisPrompt(facts: RateFacts): string {
  return facts.sources
    .map((s, i) => `[${i + 1}] ${s.source}, ${s.publishedAt.slice(0, 10)}\nTitle: ${s.title}\n${facts.sourceTexts[i]}`)
    .join('\n\n')
}

export async function generateRateAnalysisDraft(input: RateAnalysisInput, provider: AIProvider): Promise<Draft> {
  const facts = buildRateFacts(input)
  const generated = await provider.generateJSON({
    system: SYSTEM_PROMPT,
    user: buildAnalysisPrompt(facts),
    schema: GeneratedArticleSchema,
    maxTokens: 4000,
  })
  const now = new Date().toISOString()
  return {
    id: newDraftId(),
    title: generated.title.trim(),
    excerpt: generated.excerpt.trim(),
    body: generated.body.trim(),
    category: 'Exchange Rates',
    tags: generated.tags,
    status: 'draft',
    kind: 'ai_generated',
    sources: facts.sources,
    sourceTexts: facts.sourceTexts,
    provider: { name: provider.name, model: provider.model },
    disclosure: RATE_ANALYSIS_DISCLOSURE,
    createdAt: now,
    updatedAt: now,
  }
}
