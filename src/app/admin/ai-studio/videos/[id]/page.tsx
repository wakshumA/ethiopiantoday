import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdminPage } from '@/lib/admin-page'
import { validationForVideo } from '@/lib/video/script'
import { getVideo } from '@/lib/video/store'
import VideoEditor from './VideoEditor'

export const dynamic = 'force-dynamic'

export default async function VideoPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  await requireAdminPage()
  const video = getVideo(params.id)
  if (!video) notFound()

  return (
    <div className="space-y-6">
      <Link href="/admin/ai-studio/videos" className="text-sm text-blue-600 hover:underline">Back to Video Studio</Link>
      <VideoEditor initialVideo={video} initialValidation={validationForVideo(video)} />
    </div>
  )
}
