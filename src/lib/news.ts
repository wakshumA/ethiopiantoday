import sanitizeHtml from 'sanitize-html'

export const NEWS_CATEGORIES = [
  'Economy',
  'Business',
  'Finance',
  'Politics & Policy',
  'Technology',
  'Real Estate',
  'Investment',
  'International',
] as const

export type NewsCategory = (typeof NEWS_CATEGORIES)[number] | 'General'

export type NewsSource = { name: string; url: string; scope: 'ethiopia' | 'africa' }

// Ethiopian outlets come first; only feeds that responded with valid RSS when checked.
export const NEWS_SOURCES: NewsSource[] = [
  { name: 'Capital Ethiopia', url: 'https://www.capitalethiopia.com/feed/', scope: 'ethiopia' },
  { name: 'Ethiopian Business Review', url: 'https://ethiopianbusinessreview.net/feed/', scope: 'ethiopia' },
  { name: 'Fana Media', url: 'https://www.fanabc.com/english/feed/', scope: 'ethiopia' },
  { name: 'BBC Africa', url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml', scope: 'africa' },
  { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', scope: 'africa' },
  { name: 'France 24 Africa', url: 'https://www.france24.com/en/africa/rss', scope: 'africa' },
]

export type RawNewsItem = {
  link: string
  title: string
  publishedAt: string
  source: string
  scope: NewsSource['scope']
  description?: string
  thumbnail?: string
}

export type NewsItem = {
  id: string
  title: string
  link: string
  publishedAt: string
  source: string
  summary: string
  category: NewsCategory
  thumbnail?: string
  relatedIds: string[]
}

const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000
const MAX_ITEMS = 40

const ETHIOPIA_RE =
  /\b(ethiopia|ethiopian|ethiopians|addis ababa|birr|tigray|amhara|oromia|abiy|gerd|ethio[- ]telecom|national bank of ethiopia)\b/i

// Order matters: earlier categories win ties.
const CATEGORY_RULES: [Exclude<NewsCategory, 'General' | 'International'>, RegExp][] = [
  ['Real Estate', /\b(real estate|property|properties|housing|apartment|condominium|construction|land lease|mortgage)\b/gi],
  ['Investment', /\b(invest\w*|fdi|foreign direct|stock exchange|securities|bond|privati[sz]\w*|shareholder)\b/gi],
  ['Finance', /\b(bank\w*|birr|exchange rate|forex|foreign (?:currency|exchange)|remittance|interest rate|nbe|monetary|currency|loan|credit|insurance|fintech)\b/gi],
  ['Economy', /\b(econom\w*|gdp|inflation|imf|world bank|trade|export\w*|import\w*|debt|budget|reserves|tariff|fiscal|growth|cost of living)\b/gi],
  ['Technology', /\b(tech\w*|digital|telecom\w*|startup\w*|internet|mobile money|artificial intelligence|\bai\b|software|5g|data cent\w*)\b/gi],
  ['Business', /\b(compan\w*|business\w*|industr\w*|manufactur\w*|agricultur\w*|energy|coffee|factory|airline|retail|enterprise|entrepreneur\w*)\b/gi],
  ['Politics & Policy', /\b(government|parliament|election\w*|minister\w*|law|legislation|regulation\w*|polic(?:y|ies)|peace|conflict|president|prime minister|court)\b/gi],
]

const STOPWORDS = new Set([
  'about', 'after', 'amid', 'from', 'have', 'into', 'more', 'over', 'says', 'that', 'their', 'this',
  'with', 'will', 'what', 'when', 'where', 'which', 'while', 'would', 'could', 'africa', 'african',
])

export function canonicalUrl(link: string): string {
  try {
    const u = new URL(link)
    u.hash = ''
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$|ocid$|at_)/i.test(key)) u.searchParams.delete(key)
    }
    u.hostname = u.hostname.toLowerCase()
    u.pathname = u.pathname.replace(/\/+$/, '') || '/'
    return u.toString()
  } catch {
    return link.trim()
  }
}

export function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

function titleTokens(title: string): Set<string> {
  return new Set(
    normalizeTitle(title)
      .split(' ')
      .filter((w) => w.length > 3 && !STOPWORDS.has(w))
  )
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let shared = 0
  for (const t of a) if (b.has(t)) shared++
  return shared / (a.size + b.size - shared)
}

export function summarize(html: string | undefined, max = 240): string {
  if (!html) return ''
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s*(The post .* appeared first on .*)$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 0) || max).trim() + '…'
}

export function isEthiopiaRelevant(text: string): boolean {
  return ETHIOPIA_RE.test(text)
}

export function classify(title: string, summary: string, scope: NewsSource['scope']): NewsCategory {
  let best: NewsCategory | null = null
  let bestScore = 0
  for (const [category, re] of CATEGORY_RULES) {
    const inTitle = (title.match(re) ?? []).length
    const inBody = (summary.match(re) ?? []).length
    const score = inTitle * 2 + inBody
    if (score > bestScore) {
      best = category
      bestScore = score
    }
  }
  if (best) return best
  return scope === 'ethiopia' ? 'General' : 'International'
}

export function dedupe<T extends { link: string; title: string }>(items: T[]): T[] {
  const urls = new Set<string>()
  const titles = new Set<string>()
  const kept: { item: T; tokens: Set<string> }[] = []
  for (const item of items) {
    const url = canonicalUrl(item.link)
    const title = normalizeTitle(item.title)
    if (urls.has(url) || titles.has(title)) continue
    const tokens = titleTokens(item.title)
    if (kept.some((k) => jaccard(k.tokens, tokens) >= 0.8)) continue
    urls.add(url)
    titles.add(title)
    kept.push({ item, tokens })
  }
  return kept.map((k) => k.item)
}

export function findRelated(items: { id: string; title: string; category: NewsCategory }[], limit = 2): Map<string, string[]> {
  const tokens = items.map((i) => titleTokens(i.title))
  const out = new Map<string, string[]>()
  items.forEach((item, i) => {
    const scored: { id: string; score: number }[] = []
    items.forEach((other, j) => {
      if (i === j) return
      let shared = 0
      for (const t of tokens[i]) if (tokens[j].has(t)) shared++
      if (shared >= 2) scored.push({ id: other.id, score: shared + (other.category === item.category ? 1 : 0) })
    })
    out.set(item.id, scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.id))
  })
  return out
}

export function buildNewsItems(raw: RawNewsItem[], now = Date.now()): NewsItem[] {
  const prepared = raw
    .map((r) => {
      const ts = Date.parse(r.publishedAt)
      const summary = summarize(r.description)
      return { r, ts, summary }
    })
    .filter(({ r, ts, summary }) => {
      if (!r.link || !r.title.trim() || Number.isNaN(ts)) return false
      if (ts > now + 60 * 60 * 1000 || now - ts > MAX_AGE_MS) return false
      return r.scope === 'ethiopia' || isEthiopiaRelevant(`${r.title} ${summary}`)
    })
    // Ethiopian outlets win duplicates; otherwise the newest copy wins.
    .sort((a, b) => (a.r.scope === b.r.scope ? b.ts - a.ts : a.r.scope === 'ethiopia' ? -1 : 1))

  const unique = dedupe(prepared.map((p) => ({ ...p, link: p.r.link, title: p.r.title })))

  const base = unique
    .sort((a, b) => b.ts - a.ts)
    .slice(0, MAX_ITEMS)
    .map(({ r, ts, summary }) => ({
      id: canonicalUrl(r.link),
      title: r.title.trim(),
      link: r.link,
      publishedAt: new Date(ts).toISOString(),
      source: r.source,
      summary,
      category: classify(r.title, summary, r.scope),
      thumbnail: r.thumbnail,
    }))

  const related = findRelated(base)
  return base.map((item) => ({ ...item, relatedIds: related.get(item.id) ?? [] }))
}
