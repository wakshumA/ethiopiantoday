import { NextResponse } from 'next/server'
import { ADMIN_COOKIE } from '@/lib/admin-session'

export const dynamic = 'force-dynamic'

export async function POST() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set(ADMIN_COOKIE, '', { httpOnly: true, sameSite: 'strict', path: '/', maxAge: 0 })
  res.headers.set('Cache-Control', 'no-store')
  return res
}
