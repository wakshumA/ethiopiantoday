import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { getAIProvider } from '@/lib/ai/provider'
import { generateDraft } from '@/lib/article-generator'
import { dailyAiLimitReached, listDrafts, saveDraft } from '@/lib/drafts'
import { getNews } from '@/lib/news-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const GenerateSchema = z.object({ sourceIds: z.array(z.string().min(1).max(2000)).min(1).max(5) })

export async function GET(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  return NextResponse.json({ drafts: listDrafts() })
}

export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const parsed = GenerateSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Select between 1 and 5 source stories' }, { status: 400 })
  }

  const limit = dailyAiLimitReached()
  if (limit !== null) {
    return NextResponse.json({ error: `Daily generation limit (${limit}) reached` }, { status: 429 })
  }

  const wanted = new Set(parsed.data.sourceIds)
  const items = (await getNews()).filter((n) => wanted.has(n.id))
  if (items.length === 0) {
    return NextResponse.json({ error: 'None of the selected stories are available any more' }, { status: 404 })
  }

  try {
    const draft = await generateDraft(items, getAIProvider())
    return NextResponse.json({ draft: saveDraft(draft) }, { status: 201 })
  } catch (e) {
    console.error('[Drafts] Generation failed:', e instanceof Error ? e.message : e)
    const notConfigured = e instanceof Error && /is not set|Unknown AI_PROVIDER/.test(e.message)
    return NextResponse.json(
      { error: notConfigured ? (e as Error).message : 'The AI provider failed to produce a valid draft' },
      { status: notConfigured ? 503 : 502 }
    )
  }
}
