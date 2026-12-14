import Link from 'next/link'
import { requireAdminPage } from '@/lib/admin-page'
import { listDistributions } from '@/lib/distribution/store'
import { telegramConfig } from '@/lib/distribution/telegram'
import { listDrafts } from '@/lib/drafts'
import { listVideos } from '@/lib/video/store'
import DistributionCenter from './DistributionCenter'

export const dynamic = 'force-dynamic'

export default async function DistributionPage() {
  await requireAdminPage()
  const articles = listDrafts().filter((d) => d.status === 'published' && d.publishedId)
  const videos = listVideos().filter((v) => v.status === 'approved')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Distribution Center</h1>
        <Link href="/admin/ai-studio" className="text-sm text-blue-600 hover:underline">Back to dashboard</Link>
      </div>
      <DistributionCenter
        telegramConfigured={telegramConfig() !== null}
        articles={articles.map((a) => ({ id: a.id, title: a.title }))}
        videos={videos.map((v) => ({ id: v.id, title: v.title, format: v.format }))}
        initial={listDistributions()}
      />
    </div>
  )
}
