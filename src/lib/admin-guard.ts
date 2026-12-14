import { NextResponse } from 'next/server'
import { ADMIN_COOKIE, verifySessionToken } from '@/lib/admin-session'

function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return v.join('=')
  }
  return undefined
}

// Middleware already blocks unauthenticated admin routes; this re-checks inside the handler.
export async function requireAdmin(request: Request): Promise<NextResponse | null> {
  const token = readCookie(request.headers.get('cookie'), ADMIN_COOKIE)
  if (!(await verifySessionToken(token, process.env.ADMIN_SESSION_SECRET))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!['GET', 'HEAD'].includes(request.method)) {
    const origin = request.headers.get('origin')
    const host = request.headers.get('host')
    let sameOrigin = true
    try {
      sameOrigin = !origin || !host || new URL(origin).host === host
    } catch {
      sameOrigin = false
    }
    if (!sameOrigin) {
      return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 })
    }
  }
  return null
}
