import { NextResponse } from 'next/server';
import { getParallelHistory } from '@/lib/rate-data'

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const price = (v: unknown) => (typeof v === 'number' && v > 0 ? v : null)

export async function GET() {
  try {
    const history = await getParallelHistory()
    const valid = history.points
      .map((item) => ({
        timestamp: (item.time as number) * 1000,
        USD: price(item.value?.USD),
      }))
      .filter((item) => item.USD !== null)
      .sort((a, b) => b.timestamp - a.timestamp)

    const latestTs = valid[0]?.timestamp ?? null
    const chartData = (latestTs
      ? valid.filter((item) => latestTs - item.timestamp <= 24 * 60 * 60 * 1000)
      : [])
      .reverse()
    const observationIsStale = latestTs !== null && Date.now() - latestTs > 24 * 60 * 60 * 1000
    const stale = history.stale || observationIsStale
    const staleMessage = history.error ?? (observationIsStale
      ? `Latest reported USD price is from ${new Date(latestTs).toISOString().slice(0, 16).replace('T', ' ')} UTC; the source has published no newer price.`
      : undefined)

    console.log(`[Historical API] Fetched ${chartData.length} data points for last 24h`);

    const response = NextResponse.json({
      success: true,
      data: chartData,
      count: chartData.length,
      fetchedAt: history.fetchedAt,
      stale,
      error: staleMessage,
    });
    response.headers.set('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=300')
    return response

  } catch (error: any) {
    console.error('[Historical Rates API Error]:', error.message);

    return NextResponse.json(
      { success: false, data: [], count: 0, error: 'Parallel market history unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
