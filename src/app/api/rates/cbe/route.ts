import { NextResponse } from 'next/server'
import { fetchCbeSnapshot } from '@/lib/cbe-rates'
import { snapshotResponse } from '@/lib/rate-response'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return snapshotResponse(await fetchCbeSnapshot(), 'cbe')
  } catch (e) {
    console.error('[CBE] Live snapshot failed:', e instanceof Error ? e.message : e)
    return NextResponse.json(
      { rates: [], sourceName: 'Commercial Bank of Ethiopia', sourceUrl: 'https://combanketh.et', observedAt: null, stale: true, error: 'CBE feed unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
