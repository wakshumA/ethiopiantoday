import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { validationForVideo } from '@/lib/video/script'
import { getVideo, saveVideo, type VideoStatus } from '@/lib/video/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ActionSchema = z.object({ action: z.enum(['approve', 'reject', 'reopen']) })

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const denied = await requireAdmin(request)
  if (denied) return denied

  const parsed = ActionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid action' }, { status: 400 })

  const video = getVideo(params.id)
  if (!video) return NextResponse.json({ error: 'Video not found' }, { status: 404 })

  const { action } = parsed.data
  let next: VideoStatus
  if (action === 'approve') {
    if (video.status !== 'ready' || !video.files) {
      return NextResponse.json({ error: 'Only a rendered video can be approved' }, { status: 409 })
    }
    // The script may have been valid when rendered; re-check so an edited-then-unrendered state cannot slip through.
    const check = validationForVideo(video)
    if (!check.publishable) return NextResponse.json({ error: check.errors.join(' ') }, { status: 422 })
    next = 'approved'
  } else if (action === 'reject') {
    if (video.status === 'rendering') return NextResponse.json({ error: 'Wait for the render to finish' }, { status: 409 })
    next = 'rejected'
  } else {
    if (!['approved', 'rejected'].includes(video.status)) {
      return NextResponse.json({ error: `Cannot reopen a video that is ${video.status}` }, { status: 409 })
    }
    next = video.files ? 'ready' : 'script'
  }

  const saved = saveVideo({ ...video, status: next })
  return NextResponse.json({ video: saved, validation: validationForVideo(saved) })
}
