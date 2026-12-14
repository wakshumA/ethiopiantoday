import { NextResponse } from 'next/server'
import type { RateSnapshot } from '@/lib/rate-data'

// `source` and `date` keep the shape older clients already read.
export function snapshotResponse(snapshot: RateSnapshot, source: string, maxAgeSeconds = 600) {
  const ok = snapshot.rates.length > 0
  const res = NextResponse.json(
    { ...snapshot, source, date: snapshot.observedAt?.slice(0, 10) ?? null },
    { status: ok ? 200 : 503 }
  )
  res.headers.set(
    'Cache-Control',
    ok ? `public, s-maxage=${maxAgeSeconds}, stale-while-revalidate=300` : 'no-store'
  )
  return res
}
