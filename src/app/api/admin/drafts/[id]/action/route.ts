import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { validationFor } from '@/lib/article-generator'
import { applyAction } from '@/lib/draft-actions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ActionSchema = z.object({
  action: z.enum(['submit', 'approve', 'reject', 'reopen', 'publish']),
  reason: z.string().max(500).optional(),
})

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const denied = await requireAdmin(request)
  if (denied) return denied

  const parsed = ActionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid action' }, { status: 400 })

  const result = applyAction(params.id, parsed.data.action, parsed.data.reason)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ draft: result.draft, validation: validationFor(result.draft) })
}
