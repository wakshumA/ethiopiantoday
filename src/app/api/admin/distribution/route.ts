import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { prepare } from '@/lib/distribution/actions'
import { CHANNELS, listDistributions } from '@/lib/distribution/store'
import { telegramConfig } from '@/lib/distribution/telegram'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PrepareSchema = z.object({
  channel: z.enum(CHANNELS as [string, ...string[]]),
  kind: z.enum(['article', 'video']),
  refId: z.string().min(1).max(60),
})

export async function GET(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  return NextResponse.json({ distributions: listDistributions(), telegramConfigured: telegramConfig() !== null })
}

export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const parsed = PrepareSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Choose a channel and an item' }, { status: 400 })

  const result = prepare(parsed.data.channel as (typeof CHANNELS)[number], parsed.data.kind, parsed.data.refId)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ distribution: result.value }, { status: 201 })
}
