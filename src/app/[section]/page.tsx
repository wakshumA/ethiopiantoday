import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSiteUrl } from '@/lib/blog'
import NewsStoryList from '@/components/NewsStoryList'
import { getNews } from '@/lib/news-server'
import { NEWS_SECTIONS, filterForSection, getSection } from '@/lib/news-sections'

// Stories come from third-party feeds, so pages are rebuilt on a schedule.
export const revalidate = 600
export const dynamicParams = false

type Props = { params: Promise<{ section: string }> }

export function generateStaticParams() {
  // /economy has its own page with indicators as well as news.
  return NEWS_SECTIONS.filter((s) => s.slug !== 'economy').map((s) => ({ section: s.slug }))
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const section = getSection(params.section)
  if (!section) return { title: 'Not Found', robots: { index: false } }
  const items = filterForSection(await getNews(), section)
  const url = `${getSiteUrl()}/${section.slug}`
  return {
    title: section.title,
    description: section.description,
    alternates: { canonical: url },
    openGraph: { type: 'website', url, title: section.title, description: section.description },
    // A page with no stories is thin content, so it stays out of search until it has some.
    robots: items.length === 0 ? { index: false, follow: true } : undefined,
  }
}

export default async function NewsSectionPage(props: Props) {
  const params = await props.params;
  const section = getSection(params.section)
  if (!section) notFound()

  const items = filterForSection(await getNews(), section).slice(0, 30)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: section.title,
    description: section.description,
    url: `${getSiteUrl()}/${section.slug}`,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: items.map((item, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: item.link,
        name: item.title,
      })),
    },
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      <header className="space-y-3">
        <h1 className="text-4xl font-bold text-slate-900 dark:text-white">{section.title}</h1>
        <p className="text-lg text-slate-600 dark:text-slate-400">{section.description}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Headlines and short excerpts are published by the outlets named on each story. They are not verified by
          Ethiopian Today and are not financial advice.
        </p>
      </header>

      <nav aria-label="News sections" className="flex flex-wrap gap-2">
        {NEWS_SECTIONS.map((s) => (
          <Link
            key={s.slug}
            href={`/${s.slug}`}
            aria-current={s.slug === section.slug ? 'page' : undefined}
            className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
              s.slug === section.slug
                ? 'bg-blue-600 text-white border-blue-600'
                : 'border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:border-blue-400'
            }`}
          >
            {s.slug === 'news' ? 'All news' : s.title.replace(/^Ethiopian /, '')}
          </Link>
        ))}
      </nav>

      <NewsStoryList items={items} />
    </div>
  );
}
