import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_TTL_SECONDS,
  createSessionToken,
  isValidSessionSecret,
  safeEqual,
} from '@/lib/admin-session'
import { securityLogger } from '@/lib/security-logger'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const BodySchema = z.object({ password: z.string().min(1).max(256) })

const MAX_FAILURES = 5
const LOCKOUT_MS = 15 * 60 * 1000
// Per-instance only; a shared store replaces this when the database lands.
const failures = new Map<string, { count: number; resetAt: number }>()

function isLockedOut(ip: string, now: number): boolean {
  const rec = failures.get(ip)
  if (!rec) return false
  if (now > rec.resetAt) {
    failures.delete(ip)
    return false
  }
  return rec.count >= MAX_FAILURES
}

function recordFailure(ip: string, now: number) {
  const rec = failures.get(ip)
  if (!rec || now > rec.resetAt) failures.set(ip, { count: 1, resetAt: now + LOCKOUT_MS })
  else rec.count++
}

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const now = Date.now()

  const password = process.env.ADMIN_PASSWORD
  const secret = process.env.ADMIN_SESSION_SECRET
  if (!password || !isValidSessionSecret(secret)) {
    return NextResponse.json({ error: 'Admin login is not configured' }, { status: 503 })
  }

  if (isLockedOut(ip, now)) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
  }

  const parsed = BodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  if (!(await safeEqual(parsed.data.password, password))) {
    recordFailure(ip, now)
    securityLogger.log({ type: 'auth_failure', ip, path: '/api/admin/login', details: 'Invalid admin password' })
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })
  }

  failures.delete(ip)
  const res = NextResponse.json({ ok: true })
  res.cookies.set(ADMIN_COOKIE, await createSessionToken(secret, now), {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  })
  res.headers.set('Cache-Control', 'no-store')
  return res
}
