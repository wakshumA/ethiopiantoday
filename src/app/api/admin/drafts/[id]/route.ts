import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { validationFor } from '@/lib/article-generator'
import { editDraft } from '@/lib/draft-actions'
import { getDraft } from '@/lib/drafts'
import { BlogCategorySchema } from '@/lib/security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EditSchema = z
  .object({
    title: z.string().trim().min(10).max(160),
    excerpt: z.string().trim().min(20).max(200),
    body: z.string().max(20000),
    category: BlogCategorySchema,
    tags: z.array(z.string().trim().min(1).max(40)).max(8),
  })
  .partial()

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const denied = await requireAdmin(request)
  if (denied) return denied
  const draft = getDraft(params.id)
  if (!draft) return NextResponse.json({ error: 'Draft not found' }, { status: 404 })
  return NextResponse.json({ draft, validation: validationFor(draft) })
}

export async function PUT(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const denied = await requireAdmin(request)
  if (denied) return denied

  const parsed = EditSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid fields', details: parsed.error.issues.map((i) => i.message) }, { status: 400 })
  }

  const result = editDraft(params.id, parsed.data)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ draft: result.draft, validation: validationFor(result.draft) })
}
