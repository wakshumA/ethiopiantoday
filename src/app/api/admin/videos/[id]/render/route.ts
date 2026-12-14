import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { canStartRender, renderToolStatus, renderVideo } from '@/lib/video/render'
import { validationForVideo } from '@/lib/video/script'
import { getVideo } from '@/lib/video/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Rendering takes tens of seconds, so it runs in the background and the editor polls the video record.
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const denied = await requireAdmin(request)
  if (denied) return denied

  const video = getVideo(params.id)
  if (!video) return NextResponse.json({ error: 'Video not found' }, { status: 404 })

  const blocked = canStartRender(video)
  if (blocked) return NextResponse.json({ error: blocked }, { status: 409 })

  const check = validationForVideo(video)
  if (!check.publishable) return NextResponse.json({ error: check.errors.join(' ') }, { status: 422 })

  const tools = await renderToolStatus()
  if (!tools.ffmpeg || !tools.chrome) {
    return NextResponse.json(
      { error: `This server cannot render video (${!tools.ffmpeg ? 'ffmpeg' : 'Chrome'} not available). Render on a machine that has them.` },
      { status: 503 }
    )
  }

  void renderVideo(params.id).catch((e) => console.error('[Video] Unexpected render error:', e))
  return NextResponse.json({ status: 'rendering' }, { status: 202 })
}
