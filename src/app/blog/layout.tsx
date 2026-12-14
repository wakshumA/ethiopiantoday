import type { Metadata } from 'next'
import { getSiteUrl } from '@/lib/blog'

export const metadata: Metadata = {
  title: 'Blog',
  description: 'Insights on Ethiopian exchange rates, the economy and personal finance.',
  alternates: { canonical: `${getSiteUrl()}/blog`, types: { 'application/rss+xml': '/feed.xml' } },
}

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return children
}
