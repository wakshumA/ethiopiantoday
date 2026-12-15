import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { generateDailyXRatePost, getLatestDailyXRatePost } from '@/lib/daily-x-rate-post'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  return NextResponse.json({ draft: getLatestDailyXRatePost() }, {
    headers: { 'Cache-Control': 'no-store' },
  })
}

export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  try {
    const result = await generateDailyXRatePost()
    if (result.status === 'skipped') return NextResponse.json(result, { status: 503 })
    return NextResponse.json(result)
  } catch (error) {
    console.error('[Daily X draft] Admin generation failed:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Daily X draft generation failed' }, { status: 500 })
  }
}