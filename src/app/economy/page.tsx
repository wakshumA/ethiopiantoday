import type { Metadata } from 'next'
import Link from 'next/link'
import NewsStoryList from '@/components/NewsStoryList'
import { getSiteUrl } from '@/lib/blog'
import { INDICATORS, WORLD_BANK, changeSincePrevious, formatValue, getIndicators, isLagging, type IndicatorData } from '@/lib/economy'
import { getNews } from '@/lib/news-server'
import { NEWS_SECTIONS, filterForSection, getSection } from '@/lib/news-sections'

// Indicators change at most yearly, news changes often; the page is rebuilt hourly.
export const revalidate = 3600

const TITLE = 'Ethiopian Economy: GDP, Inflation, Trade, Reserves and News'
const DESCRIPTION =
  'Key Ethiopian economic indicators from the World Bank, each with its year and source, explained in plain language, plus the latest economy and finance news.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${getSiteUrl()}/economy` },
  openGraph: { type: 'website', url: `${getSiteUrl()}/economy`, title: TITLE, description: DESCRIPTION },
}

function Card({ d }: { d: IndicatorData }) {
  const points = d.series?.points ?? []
  const last = points[points.length - 1]
  const change = last ? changeSincePrevious(d.def.unit, points) : null
  const lagging = last ? isLagging(last.year) : false

  return (
    <li>
      <Link
        href={`/economy/${d.def.slug}`}
        className="block h-full rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 p-4 hover:ring-blue-400 transition-shadow"
      >
        <p className="text-sm text-slate-600 dark:text-slate-400">{d.def.label}</p>
        {last ? (
          <>
            <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">{formatValue(d.def.unit, last.value)}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {last.year}
              {change ? ` · ${change.text}` : ''}
            </p>
            {lagging && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">Latest available data is from {last.year}.</p>}
          </>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Data temporarily unavailable.</p>
        )}
      </Link>
    </li>
  )
}

export default async function EconomyPage() {
  const [data, news] = await Promise.all([getIndicators(), getNews()])
  const section = getSection('economy')!
  const stories = filterForSection(news, section).slice(0, 8)
  const topics = Array.from(new Set(INDICATORS.map((i) => i.topic)))
  const updated = data.map((d) => d.series?.lastUpdated).filter((x): x is string => !!x).sort().pop()

  return (
    <div className="max-w-5xl mx-auto space-y-10">
      <header className="space-y-3">
        <h1 className="text-4xl font-bold text-slate-900 dark:text-white">Ethiopian Economy</h1>
        <p className="text-lg text-slate-600 dark:text-slate-400">{DESCRIPTION}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Statistics are annual and published with a delay, so they describe past years, not today. They are not forecasts and are not financial advice.
        </p>
      </header>

      <nav aria-label="News sections" className="flex flex-wrap gap-2">
        {NEWS_SECTIONS.map((s) => (
          <Link
            key={s.slug}
            href={`/${s.slug}`}
            aria-current={s.slug === 'economy' ? 'page' : undefined}
            className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
              s.slug === 'economy'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:border-blue-400'
            }`}
          >
            {s.slug === 'news' ? 'All news' : s.title.replace(/^Ethiopian /, '')}
          </Link>
        ))}
      </nav>

      {topics.map((topic) => (
        <section key={topic} aria-labelledby={`topic-${topic}`} className="space-y-3">
          <h2 id={`topic-${topic}`} className="text-xl font-semibold text-slate-900 dark:text-white">{topic}</h2>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.filter((d) => d.def.topic === topic).map((d) => <Card key={d.def.slug} d={d} />)}
          </ul>
        </section>
      ))}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Source: {WORLD_BANK.name} ({WORLD_BANK.license}){updated ? `; last updated by the World Bank on ${updated}` : ''}. Recent years can be revised.
      </p>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Latest economy and finance news</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Headlines and short excerpts are published by the outlets named on each story and are not verified by Ethiopian Today.
        </p>
        <NewsStoryList items={stories} />
      </section>
    </div>
  )
}
