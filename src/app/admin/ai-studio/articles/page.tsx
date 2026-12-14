import Link from 'next/link'
import { requireAdminPage } from '@/lib/admin-page'
import { INDICATORS } from '@/lib/economy'
import { listDrafts } from '@/lib/drafts'
import { getNews } from '@/lib/news-server'
import ArticleStudio from './ArticleStudio'

export const dynamic = 'force-dynamic'

export default async function ArticlesPage() {
  await requireAdminPage()
  const [news, drafts] = [await getNews(), listDrafts()]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Article Studio</h1>
        <Link href="/admin/ai-studio" className="text-sm text-blue-600 hover:underline">Back to dashboard</Link>
      </div>
      <ArticleStudio
        indicators={INDICATORS.map((i) => ({ slug: i.slug, label: i.label }))}
        news={news.map((n) => ({ id: n.id, title: n.title, source: n.source, category: n.category, publishedAt: n.publishedAt }))}
        drafts={drafts.map((d) => ({ id: d.id, title: d.title, status: d.status, kind: d.kind, updatedAt: d.updatedAt }))}
      />
    </div>
  )
}
