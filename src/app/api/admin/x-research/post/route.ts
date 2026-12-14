import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { postTweet } from '@/lib/twitter'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PostSchema = z.object({ text: z.string().trim().min(1).max(280) })

export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const parsed = PostSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'X post must be between 1 and 280 characters' }, { status: 400 })

  const result = await postTweet(parsed.data.text)
  if (!result.success) return NextResponse.json({ error: result.error }, { status: 502 })

  return NextResponse.json({
    success: true,
    id: result.data?.data?.id,
    url: result.data?.data?.id ? `https://x.com/i/status/${result.data.data.id}` : undefined,
  }, { status: 201 })
}