import { NextResponse } from 'next/server'
import { defaultDailyDeps, runDailyDrafts } from '@/lib/daily-workflow'
import { validateBearerToken } from '@/lib/security'
import { securityLogger } from '@/lib/security-logger'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

// Called by a scheduler (GitHub Actions). It only creates drafts for admin approval and never publishes.
export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown'
  if (!validateBearerToken(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    securityLogger.log({ type: 'auth_failure', ip, path: '/api/cron/daily-drafts', details: 'Invalid cron secret' })
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let deps
  try {
    deps = defaultDailyDeps()
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'AI provider not configured' }, { status: 503 })
  }

  const results = await runDailyDrafts(deps)
  const failed = results.some((r) => r.status === 'failed')
  return NextResponse.json({ results }, { status: failed ? 502 : 200 })
}
