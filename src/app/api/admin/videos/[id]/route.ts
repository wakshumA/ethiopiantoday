import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { validationForVideo } from '@/lib/video/script'
import { SceneSchema } from '@/lib/video/script'
import { getVideo, saveVideo } from '@/lib/video/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EditSchema = z
  .object({
    title: z.string().trim().min(5).max(120),
    scenes: z.array(SceneSchema).min(1).max(12),
  })
  .partial()

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const denied = await requireAdmin(request)
  if (denied) return denied
  const video = getVideo(params.id)
  if (!video) return NextResponse.json({ error: 'Video not found' }, { status: 404 })
  return NextResponse.json({ video, validation: validationForVideo(video) })
}

export async function PUT(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const denied = await requireAdmin(request)
  if (denied) return denied

  const parsed = EditSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid script', details: parsed.error.issues.map((i) => i.message) }, { status: 400 })
  }

  const video = getVideo(params.id)
  if (!video) return NextResponse.json({ error: 'Video not found' }, { status: 404 })
  if (video.status === 'rendering') return NextResponse.json({ error: 'Wait for the render to finish' }, { status: 409 })
  if (video.status === 'approved') return NextResponse.json({ error: 'Reopen an approved video before editing' }, { status: 409 })

  // Editing makes any rendered file out of date, so the video returns to the script stage.
  const saved = saveVideo({ ...video, ...parsed.data, status: 'script', files: undefined, durationSec: undefined, error: undefined })
  return NextResponse.json({ video: saved, validation: validationForVideo(saved) })
}
