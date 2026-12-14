import type { NewsCategory, NewsItem } from '@/lib/news'

export type NewsSection = {
  slug: string
  title: string
  description: string
  categories: NewsCategory[]
  // Stories outside `categories` that match this pattern are also included.
  keywords?: RegExp
}

export const NEWS_SECTIONS: NewsSection[] = [
  {
    slug: 'news',
    title: 'Ethiopian Top News',
    description: 'Recent Ethiopian economy, business, finance, policy and investment stories from Ethiopian and international outlets, with links to the original reports.',
    categories: ['Economy', 'Business', 'Finance', 'Politics & Policy', 'Technology', 'Real Estate', 'Investment', 'International', 'General'],
  },
  {
    slug: 'economy',
    title: 'Ethiopian Economy',
    description: 'Reporting on Ethiopian growth, inflation, trade, monetary policy and the Birr, with links to the original reports.',
    categories: ['Economy', 'Finance'],
  },
  {
    slug: 'business',
    title: 'Ethiopian Business News',
    description: 'Reporting on Ethiopian companies, industry, agriculture, energy, telecoms and technology, with links to the original reports.',
    categories: ['Business', 'Technology'],
  },
  {
    slug: 'investment',
    title: 'Ethiopian Investment and Real Estate',
    description: 'Reporting on investment, construction, property and the capital market in Ethiopia, with links to the original reports.',
    categories: ['Investment', 'Real Estate'],
  },
  {
    slug: 'remittance',
    title: 'Remittance and Banking in Ethiopia',
    description: 'Reporting on banks, remittances, money transfers and foreign currency services in Ethiopia, with links to the original reports.',
    categories: ['Finance'],
    keywords: /\b(remittance\w*|diaspora|money transfer\w*|western union|foreign currency|forex)\b/i,
  },
]

export function getSection(slug: string): NewsSection | undefined {
  return NEWS_SECTIONS.find((s) => s.slug === slug)
}

export function filterForSection(items: NewsItem[], section: NewsSection): NewsItem[] {
  return items.filter(
    (i) =>
      section.categories.includes(i.category) ||
      (section.keywords?.test(`${i.title} ${i.summary}`) ?? false)
  )
}
