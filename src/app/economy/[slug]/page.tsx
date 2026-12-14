import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import IndicatorChart from '@/components/IndicatorChart'
import { getSiteUrl } from '@/lib/blog'
import {
  INDICATORS,
  WORLD_BANK,
  changeSincePrevious,
  formatValue,
  getIndicator,
  getIndicators,
  isLagging,
  sourceUrl,
} from '@/lib/economy'

export const revalidate = 3600
export const dynamicParams = false

type Props = { params: Promise<{ slug: string }> }

export function generateStaticParams() {
  return INDICATORS.map((i) => ({ slug: i.slug }))
}

async function load(slug: string) {
  const def = getIndicator(slug)
  if (!def) return null
  const data = (await getIndicators()).find((d) => d.def.slug === slug)
  return { def, series: data?.series ?? null }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { slug } = await props.params
  const loaded = await load(slug)
  if (!loaded) return { title: 'Not Found', robots: { index: false } }
  const { def, series } = loaded
  const last = series?.points[series.points.length - 1]
  const description = last
    ? `Ethiopia's ${def.label.toLowerCase()} was ${formatValue(def.unit, last.value)} in ${last.year}, according to World Bank data. ${def.what}`
    : `${def.label} for Ethiopia from World Bank data. ${def.what}`
  const url = `${getSiteUrl()}/economy/${def.slug}`
  const title = `${def.label} in Ethiopia`
  return {
    title,
    description: description.slice(0, 300),
    alternates: { canonical: url },
    openGraph: { type: 'article', url, title, description: description.slice(0, 300) },
    // Without data the page would be empty content, so it stays out of search for now.
    robots: series ? undefined : { index: false, follow: true },
  }
}

export default async function IndicatorPage(props: Props) {
  const { slug } = await props.params
  const loaded = await load(slug)
  if (!loaded) notFound()
  const { def, series } = loaded

  const points = series?.points ?? []
  const last = points[points.length - 1]
  const change = last ? changeSincePrevious(def.unit, points) : null
  const recent = points.slice(-15).reverse()

  return (
    <article className="max-w-4xl mx-auto space-y-8">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href="/economy" className="text-blue-600 dark:text-blue-400 hover:underline">Ethiopian Economy</Link>
        <span className="mx-2 text-slate-400">/</span>
        <span className="text-slate-600 dark:text-slate-400">{def.label}</span>
      </nav>

      <header className="space-y-3">
        <h1 className="text-4xl font-bold text-slate-900 dark:text-white">{def.label} in Ethiopia</h1>
        {last ? (
          <div>
            <p className="text-5xl font-bold tabular-nums text-blue-700 dark:text-blue-400">{formatValue(def.unit, last.value)}</p>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Latest available: {last.year}
              {change ? ` · ${change.text}` : ''}
            </p>
            {isLagging(last.year) && (
              <p className="mt-1 text-sm text-amber-700 dark:text-amber-400">
                The World Bank has no more recent figure for this indicator, so this describes {last.year}, not today.
              </p>
            )}
          </div>
        ) : (
          <p className="text-slate-600 dark:text-slate-400">Data is temporarily unavailable. We do not show estimated values.</p>
        )}
      </header>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">What this measures</h2>
        <p className="text-slate-700 dark:text-slate-300">{def.what}</p>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white pt-2">Keep in mind</h2>
        <p className="text-slate-700 dark:text-slate-300">{def.caveat}</p>
      </section>

      {points.length >= 2 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{points[0].year} to {last.year}</h2>
          <IndicatorChart points={points} unit={def.unit} label={def.label} />
        </section>
      )}

      {recent.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Recent years</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-700">
                <th className="py-2 font-medium">Year</th>
                <th className="py-2 font-medium">{def.label}</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((p) => (
                <tr key={p.year} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-2 tabular-nums">{p.year}</td>
                  <td className="py-2 tabular-nums">{formatValue(def.unit, p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <footer className="space-y-2 text-xs text-slate-500 dark:text-slate-400">
        <p>
          Source:{' '}
          <a href={sourceUrl(def)} target="_blank" rel="noopener noreferrer" className="underline">
            {WORLD_BANK.name}
          </a>{' '}
          ({WORLD_BANK.license}), indicator {def.code}
          {series?.lastUpdated ? `. Last updated by the World Bank on ${series.lastUpdated}` : ''}. Recent years can be revised. This is published
          statistics, not a forecast or financial advice.
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-2">
          {INDICATORS.filter((i) => i.slug !== def.slug).map((i) => (
            <li key={i.slug}>
              <Link href={`/economy/${i.slug}`} className="text-blue-600 dark:text-blue-400 hover:underline">{i.label}</Link>
            </li>
          ))}
        </ul>
      </footer>
    </article>
  )
}
