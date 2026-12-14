import { getReliableImageUrl } from '@/lib/imageUtils'
import { NEWS_SOURCES, buildNewsItems, type NewsItem, type NewsSource, type RawNewsItem } from '@/lib/news'

const CACHE_TTL_MS = 5 * 60 * 1000

let cache: { ts: number; data: NewsItem[] } | null = null

function firstImgFromHtml(html: string | undefined): string | undefined {
  if (!html) return undefined
  const m = html.match(/<img[^>]*src=["']([^"']+)["'][^>]*>/i)
  return m?.[1]
}

async function fetchRSS(source: NewsSource): Promise<RawNewsItem[]> {
  const Parser = (await import('rss-parser')).default
  const parser = new Parser({
    timeout: 8000,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EthiopianTodayBot/1.0)' },
  })
  let feed: any
  try {
    feed = await parser.parseURL(source.url)
    console.log(`[RSS] Successfully fetched from ${source.name}: ${feed.items?.length || 0} items`)
  } catch (e) {
    console.error(`[RSS] Failed to fetch from ${source.name}:`, e instanceof Error ? e.message : String(e))
    return []
  }
  const items: RawNewsItem[] = []
  for (const it of feed.items ?? []) {
    const link = (it.link || it.guid || '').toString()
    if (!link) continue
    const enclosureUrl = it?.enclosure?.url || it?.enclosures?.[0]?.url
    const mediaContent = it['media:content']?.url || (Array.isArray(it['media:content']) ? it['media:content']?.[0]?.url : undefined)
    const mediaThumbNode = it['media:thumbnail']
    const mediaThumb = Array.isArray(mediaThumbNode)
      ? (mediaThumbNode[0]?.url || mediaThumbNode[0]?.$?.url)
      : (mediaThumbNode?.url || mediaThumbNode?.$?.url)
    const imageField = it?.image?.url || it?.image
    const originalThumb = enclosureUrl || mediaContent || mediaThumb || imageField || firstImgFromHtml(it?.content || it['content:encoded'])

    items.push({
      link,
      title: (it.title || '').toString(),
      publishedAt: (it.isoDate || it.pubDate || '').toString(),
      source: source.name,
      scope: source.scope,
      description: (it.contentSnippet || it.content || it.summary || it.description || '').toString(),
      // Only the story's own image is shown; no stock photo is substituted.
      thumbnail: getReliableImageUrl(typeof originalThumb === 'string' ? originalThumb : undefined),
    })
  }
  return items
}

export function getCachedNews(): NewsItem[] | null {
  return cache && Date.now() - cache.ts < CACHE_TTL_MS ? cache.data : null
}

export async function getNews(force = false): Promise<NewsItem[]> {
  const cached = force ? null : getCachedNews()
  if (cached) return cached

  const results = await Promise.allSettled(NEWS_SOURCES.map((s) => fetchRSS(s)))
  const raw: RawNewsItem[] = []
  for (const r of results) {
    if (r.status === 'fulfilled') raw.push(...r.value)
  }
  const data = buildNewsItems(raw)
  // An empty result is usually an outage, so it is not cached.
  if (data.length > 0) cache = { ts: Date.now(), data }
  return data
}
