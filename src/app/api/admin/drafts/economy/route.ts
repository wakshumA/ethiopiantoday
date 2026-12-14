import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { getAIProvider } from '@/lib/ai/provider'
import { dailyAiLimitReached, saveDraft } from '@/lib/drafts'
import { generateEconomyDraft } from '@/lib/economy-analysis'
import { INDICATORS, getIndicators } from '@/lib/economy'
import { getNews } from '@/lib/news-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const BodySchema = z.object({ slug: z.enum(INDICATORS.map((i) => i.slug) as [string, ...string[]]) })

export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const parsed = BodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Choose an indicator' }, { status: 400 })

  const limit = dailyAiLimitReached()
  if (limit !== null) return NextResponse.json({ error: `Daily generation limit (${limit}) reached` }, { status: 429 })

  const [indicators, news] = await Promise.all([getIndicators(), getNews()])
  const entry = indicators.find((i) => i.def.slug === parsed.data.slug)
  if (!entry?.series || entry.series.points.length < 2) {
    return NextResponse.json({ error: 'No World Bank data is available for this indicator right now.' }, { status: 409 })
  }

  try {
    const draft = await generateEconomyDraft(entry.def, entry.series, news, getAIProvider())
    return NextResponse.json({ draft: saveDraft(draft) }, { status: 201 })
  } catch (e) {
    console.error('[Drafts] Economy explainer failed:', e instanceof Error ? e.message : e)
    const notConfigured = e instanceof Error && /is not set|Unknown AI_PROVIDER/.test(e.message)
    return NextResponse.json(
      { error: notConfigured ? (e as Error).message : 'The AI provider failed to produce a valid draft' },
      { status: notConfigured ? 503 : 502 }
    )
  }
}
