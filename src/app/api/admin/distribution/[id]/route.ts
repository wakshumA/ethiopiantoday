import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { edit } from '@/lib/distribution/actions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EditSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    body: z.string().trim().min(5).max(6000),
    hashtags: z.array(z.string().trim().regex(/^#\w{1,50}$/)).max(10),
  })
  .partial()

export async function PUT(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const denied = await requireAdmin(request)
  if (denied) return denied
  const parsed = EditSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid text or hashtags' }, { status: 400 })

  const result = edit(params.id, parsed.data)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ distribution: result.value })
}
