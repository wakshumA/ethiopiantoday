import { NextResponse } from 'next/server'
import { generateDailyXRatePost } from '@/lib/daily-x-rate-post'
import { validateBearerToken } from '@/lib/security'
import { securityLogger } from '@/lib/security-logger'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown'
  if (!validateBearerToken(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    securityLogger.log({ type: 'auth_failure', ip, path: '/api/cron/daily-x-post', details: 'Invalid cron secret' })
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await generateDailyXRatePost()
    if (result.status === 'skipped') {
      return NextResponse.json(result, { status: 503 })
    }

    return NextResponse.json({
      status: result.status,
      observedAt: result.draft.observedAt,
      sourceName: result.draft.sourceName,
      characterCount: result.draft.text.length,
    })
  } catch (error) {
    console.error('[Daily X draft] Generation failed:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Daily X draft generation failed' }, { status: 500 })
  }
}