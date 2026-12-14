import type { AIProvider } from '@/lib/ai/provider'
import { GeneratedArticleSchema } from '@/lib/article-generator'
import type { SourceRef } from '@/lib/article-validation'
import { newDraftId, type Draft } from '@/lib/drafts'
import { WORLD_BANK, changeSincePrevious, formatValue, sourceUrl, type IndicatorDef, type Series } from '@/lib/economy'
import { canonicalUrl, type NewsItem } from '@/lib/news'

export const ECONOMY_DISCLOSURE =
  'This explainer was drafted with AI from World Bank published statistics and the news sources listed above, and reviewed by an editor. It describes past data, is not a forecast and is not financial advice.'

export type EconomyFacts = { sources: SourceRef[]; sourceTexts: string[] }

const YEARS_SHOWN = 10

// Kept narrow, and a story must also be about Ethiopia, so reports on other countries are not picked up.
const ETHIOPIA_RE = /\b(ethiopia\w*|birr|addis ababa)\b/i
const TOPIC_RE: Record<string, RegExp> = {
  'gdp-growth': /\b(gdp|economic growth|economy grew)\b/i,
  inflation: /\b(inflation|consumer prices?|cost of living)\b/i,
  'gdp-per-capita': /\b(per capita|gdp)\b/i,
  exports: /\bexports?\b/i,
  imports: /\bimports?\b/i,
  reserves: /\b(foreign (?:currency|exchange) reserves?|reserves)\b/i,
  remittances: /\bremittances?\b/i,
  'foreign-direct-investment': /\b(foreign direct investment|fdi|foreign investors?)\b/i,
  'exchange-rate': /\b(exchange rates?|birr|devalu\w*)\b/i,
  'public-debt': /\b(debt|bondholders|restructuring)\b/i,
}

export function pickIndicatorNews(def: IndicatorDef, items: NewsItem[], limit = 3): NewsItem[] {
  const topic = TOPIC_RE[def.slug]
  if (!topic) return []
  return items
    .filter((i) => {
      const text = `${i.title} ${i.summary}`
      return topic.test(text) && ETHIOPIA_RE.test(text)
    })
    .slice(0, limit)
}

const round1 = (n: number) => Math.round(n * 10) / 10

// Every figure the AI may use is written out here, so the numbers it cites can be traced to a source.
export function buildEconomyFacts(def: IndicatorDef, series: Series, news: NewsItem[]): EconomyFacts {
  const points = series.points.slice(-YEARS_SHOWN)
  if (points.length < 2) throw new Error('Not enough World Bank data for this indicator')

  const first = points[0]
  const last = points[points.length - 1]
  const hi = points.reduce((a, b) => (b.value > a.value ? b : a))
  const lo = points.reduce((a, b) => (b.value < a.value ? b : a))
  const fmt = (v: number) => formatValue(def.unit, v)

  const lines = [
    `Ethiopia, ${def.label}, World Bank indicator ${def.code}. Annual data, years ${first.year} to ${last.year}.`,
    ...points.map((p) => `${p.year}: ${fmt(p.value)}.`),
    `Latest available year: ${last.year}. Highest in this period: ${fmt(hi.value)} in ${hi.year}. Lowest in this period: ${fmt(lo.value)} in ${lo.year}.`,
  ]
  const ch = changeSincePrevious(def.unit, points)
  if (ch) lines.push(`Change from ${ch.fromYear} to ${last.year}: ${ch.text.replace(/ vs \d{4}$/, '')}.`)

  if (def.unit === 'percent') {
    const avg = round1(points.reduce((s, p) => s + p.value, 0) / points.length)
    lines.push(`Average of the ${points.length} yearly values: ${avg.toFixed(1)}%.`)
  } else if (first.value !== 0) {
    const p = round1(((last.value - first.value) / Math.abs(first.value)) * 100)
    lines.push(`Change from ${first.year} to ${last.year}: ${p > 0 ? '+' : ''}${p}%.`)
  }
  lines.push(`What the indicator measures: ${def.what}`, `Limitation: ${def.caveat}`)
  if (series.lastUpdated) lines.push(`World Bank last updated this dataset on ${series.lastUpdated}.`)

  const sources: SourceRef[] = [
    { title: `${def.label}, Ethiopia (${def.code})`, url: sourceUrl(def), source: WORLD_BANK.name, publishedAt: series.fetchedAt },
  ]
  const sourceTexts = [lines.join('\n')]

  for (const item of pickIndicatorNews(def, news)) {
    sources.push({ title: item.title, url: canonicalUrl(item.link), source: item.source, publishedAt: item.publishedAt })
    sourceTexts.push(`${item.title}\n${item.summary}`)
  }
  return { sources, sourceTexts }
}

const SYSTEM_PROMPT = `You write short plain-language explainers of Ethiopian economic indicators for a finance website.
You receive numbered sources: [1] is official statistics from the World Bank, and any others are news items.
Rules:
- Use ONLY the facts and numbers in the sources. Never add figures, dates, causes or events from memory.
- Copy numbers exactly as written in the sources; do not round or recompute them. Use plain ASCII hyphens in dates and numbers.
- The title and excerpt must not contain any numbers or percentages; describe direction and size in words.
- Put a citation marker like [1] after every sentence that states a fact or number.
- Describe what the data shows (direction, size, period). Explain a cause ONLY if a news source states it, and attribute it ("The outlet reports ... [2]"). Otherwise say the data alone does not explain why.
- Say clearly which year is the latest available and that the figures describe past years.
- Do not predict the future, give advice or say what people should do.
- Use these Markdown headings: "## What this measures", "## What the data shows", "## What outlets report" (only if news sources exist), "## What this does not tell us".
- 250-400 words. No heading called "Sources".
Respond with JSON: {"title": string, "excerpt": string (max 160 chars), "body": string, "tags": string[]}.`

export function buildEconomyPrompt(facts: EconomyFacts): string {
  return facts.sources
    .map((s, i) => `[${i + 1}] ${s.source}, ${s.publishedAt.slice(0, 10)}\nTitle: ${s.title}\n${facts.sourceTexts[i]}`)
    .join('\n\n')
}

export async function generateEconomyDraft(
  def: IndicatorDef,
  series: Series,
  news: NewsItem[],
  provider: AIProvider
): Promise<Draft> {
  const facts = buildEconomyFacts(def, series, news)
  const generated = await provider.generateJSON({
    system: SYSTEM_PROMPT,
    user: buildEconomyPrompt(facts),
    schema: GeneratedArticleSchema,
    maxTokens: 4000,
  })
  const now = new Date().toISOString()
  return {
    id: newDraftId(),
    title: generated.title.trim(),
    excerpt: generated.excerpt.trim(),
    body: generated.body.trim(),
    category: 'Economic News',
    tags: generated.tags,
    status: 'draft',
    kind: 'ai_generated',
    sources: facts.sources,
    sourceTexts: facts.sourceTexts,
    provider: { name: provider.name, model: provider.model },
    disclosure: ECONOMY_DISCLOSURE,
    createdAt: now,
    updatedAt: now,
  }
}
