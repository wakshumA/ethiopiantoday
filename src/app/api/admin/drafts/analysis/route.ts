import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { getAIProvider } from '@/lib/ai/provider'
import { dailyAiLimitReached, saveDraft } from '@/lib/drafts'
import { getNews } from '@/lib/news-server'
import { generateRateAnalysisDraft } from '@/lib/rate-analysis'
import { NBE_CODES, SERIES_RANGES, getNbeSeries, getOfficialSnapshot, getParallelSnapshot } from '@/lib/rate-data'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const BodySchema = z.object({
  code: z.enum(NBE_CODES as [string, ...string[]]),
  days: z.number().refine((d) => (SERIES_RANGES as readonly number[]).includes(d), 'days must be 7, 30 or 90'),
})

export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const parsed = BodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Choose a currency and a period of 7, 30 or 90 days' }, { status: 400 })
  }

  const limit = dailyAiLimitReached()
  if (limit !== null) {
    return NextResponse.json({ error: `Daily generation limit (${limit}) reached` }, { status: 429 })
  }

  const { code, days } = parsed.data
  const [{ points, failedDays }, official, parallel, news] = await Promise.all([
    getNbeSeries(code, days),
    getOfficialSnapshot(),
    getParallelSnapshot(),
    getNews(),
  ])

  // An analysis built on a gappy series could misstate the period, so it waits for complete data.
  if (failedDays > 0 || points.length < 3) {
    return NextResponse.json(
      { error: 'NBE history for this period is still loading or incomplete. Try again in a minute.' },
      { status: 409 }
    )
  }

  try {
    const draft = await generateRateAnalysisDraft({ code, days, series: points, official, parallel, news }, getAIProvider())
    return NextResponse.json({ draft: saveDraft(draft) }, { status: 201 })
  } catch (e) {
    console.error('[Drafts] Rate analysis failed:', e instanceof Error ? e.message : e)
    const notConfigured = e instanceof Error && /is not set|Unknown AI_PROVIDER/.test(e.message)
    return NextResponse.json(
      { error: notConfigured ? (e as Error).message : 'The AI provider failed to produce a valid draft' },
      { status: notConfigured ? 503 : 502 }
    )
  }
}
