import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { getAIProvider } from '@/lib/ai/provider'
import { getDraft } from '@/lib/drafts'
import { NBE_CODES, SERIES_RANGES, getNbeSeries } from '@/lib/rate-data'
import { renderToolStatus } from '@/lib/video/render'
import { generateVideoScript } from '@/lib/video/script'
import { listVideos, saveVideo } from '@/lib/video/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const CreateSchema = z.object({
  draftId: z.string().min(1).max(60),
  format: z.enum(['landscape', 'vertical']).default('landscape'),
  chart: z
    .object({
      code: z.enum(NBE_CODES as [string, ...string[]]),
      days: z.number().refine((d) => (SERIES_RANGES as readonly number[]).includes(d), 'days must be 7, 30 or 90'),
    })
    .optional(),
})

export async function GET(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  return NextResponse.json({ videos: listVideos(), tools: await renderToolStatus() })
}

export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const parsed = CreateSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Choose an article and a format' }, { status: 400 })
  const { draftId, format, chart } = parsed.data

  const draft = getDraft(draftId)
  if (!draft || draft.status === 'rejected') {
    return NextResponse.json({ error: 'Article not found or rejected' }, { status: 404 })
  }

  const limit = Number(process.env.AI_DAILY_VIDEO_SCRIPT_LIMIT || 10)
  const since = Date.now() - 24 * 60 * 60 * 1000
  if (listVideos().filter((v) => Date.parse(v.createdAt) >= since).length >= limit) {
    return NextResponse.json({ error: `Daily video script limit (${limit}) reached` }, { status: 429 })
  }

  let chartData
  if (chart) {
    // A chart over a gappy series could misstate the period, so incomplete history is refused.
    const { points, failedDays } = await getNbeSeries(chart.code, chart.days)
    if (failedDays > 0 || points.length < 3) {
      return NextResponse.json({ error: 'NBE history for this chart is still loading or incomplete. Try again in a minute.' }, { status: 409 })
    }
    chartData = {
      code: chart.code,
      days: chart.days,
      points,
      sourceName: 'National Bank of Ethiopia',
      observedAt: points[points.length - 1].date,
    }
  }

  try {
    const video = await generateVideoScript(draft, getAIProvider(), { format, chart: chartData })
    return NextResponse.json({ video: saveVideo(video) }, { status: 201 })
  } catch (e) {
    console.error('[Video] Script generation failed:', e instanceof Error ? e.message : e)
    const notConfigured = e instanceof Error && /is not set|Unknown AI_PROVIDER/.test(e.message)
    return NextResponse.json(
      { error: notConfigured ? (e as Error).message : 'The AI provider failed to produce a valid script' },
      { status: notConfigured ? 503 : 502 }
    )
  }
}
