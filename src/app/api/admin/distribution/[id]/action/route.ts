import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { cancel, markPosted, send } from '@/lib/distribution/actions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const ActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('send') }),
  z.object({ action: z.literal('cancel') }),
  z.object({ action: z.literal('mark_posted'), url: z.string().url().max(500) }),
])

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const denied = await requireAdmin(request)
  if (denied) return denied
  const parsed = ActionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid action' }, { status: 400 })

  const result =
    parsed.data.action === 'send'
      ? await send(params.id)
      : parsed.data.action === 'cancel'
        ? cancel(params.id)
        : markPosted(params.id, parsed.data.url)

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  // A failed send is saved on the record so it can be retried, and is reported here as an upstream error.
  if (result.value.status === 'failed') {
    return NextResponse.json({ error: result.value.error ?? 'Send failed', distribution: result.value }, { status: 502 })
  }
  return NextResponse.json({ distribution: result.value })
}
