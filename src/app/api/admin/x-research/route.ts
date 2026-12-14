import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { researchSearchSuggestions } from '@/lib/search-research'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  try {
    return NextResponse.json(await researchSearchSuggestions(), {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Search research failed' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}