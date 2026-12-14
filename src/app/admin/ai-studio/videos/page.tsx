import Link from 'next/link'
import { requireAdminPage } from '@/lib/admin-page'
import { listDrafts } from '@/lib/drafts'
import { renderToolStatus } from '@/lib/video/render'
import { listVideos } from '@/lib/video/store'
import VideoStudio from './VideoStudio'

export const dynamic = 'force-dynamic'

export default async function VideosPage() {
  await requireAdminPage()
  const [tools, videos, drafts] = [await renderToolStatus(), listVideos(), listDrafts().filter((d) => d.status !== 'rejected')]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Video Studio</h1>
        <Link href="/admin/ai-studio" className="text-sm text-blue-600 hover:underline">Back to dashboard</Link>
      </div>
      <VideoStudio
        tools={tools}
        drafts={drafts.map((d) => ({ id: d.id, title: d.title, status: d.status }))}
        videos={videos.map((v) => ({ id: v.id, title: v.title, status: v.status, format: v.format, updatedAt: v.updatedAt }))}
      />
    </div>
  )
}
