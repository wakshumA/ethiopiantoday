import { NextResponse } from 'next/server'
import { z } from 'zod'
import { NBE_CODES, NBE_SOURCE, SERIES_RANGES, buildSeriesStats, getNbeSeries } from '@/lib/rate-data'

export const dynamic = 'force-dynamic'

const QuerySchema = z.object({
  code: z.enum(NBE_CODES as [string, ...string[]]).default('USD'),
  days: z.coerce.number().refine((d) => (SERIES_RANGES as readonly number[]).includes(d), 'days must be 7, 30 or 90').default(30),
})

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const parsed = QuerySchema.safeParse({
    code: searchParams.get('code') ?? undefined,
    days: searchParams.get('days') ?? undefined,
  })
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid query. Use code (e.g. USD) and days (7, 30 or 90).' }, { status: 400 })
  }

  const { code, days } = parsed.data
  const { points, failedDays } = await getNbeSeries(code, days)
  if (points.length === 0) {
    return NextResponse.json(
      { error: 'No NBE history available right now', code, days, points: [], partial: failedDays > 0 },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  return NextResponse.json(
    {
      code,
      days,
      points,
      stats: buildSeriesStats(points),
      sourceName: NBE_SOURCE.name,
      sourceUrl: NBE_SOURCE.url,
      observedAt: points[points.length - 1].date,
      // Some dates could not be fetched, so the series may have gaps beyond non-publishing days.
      partial: failedDays > 0,
    },
    { headers: { 'Cache-Control': failedDays > 0 ? 'no-store' : 'public, s-maxage=3600, stale-while-revalidate=600' } }
  )
}
