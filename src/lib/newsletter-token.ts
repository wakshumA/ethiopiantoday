import crypto from 'crypto'

export type TokenPurpose = 'confirm' | 'unsubscribe'

export const CONFIRM_TTL_MS = 7 * 24 * 60 * 60 * 1000

export function newsletterSecret(): string | null {
  const s = process.env.NEWSLETTER_SECRET || process.env.ADMIN_SESSION_SECRET
  return s && s.length >= 32 ? s : null
}

function sign(secret: string, payload: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url')
}

// Unsubscribe links never expire, because every email must be able to opt out.
export function createToken(purpose: TokenPurpose, email: string, now = Date.now()): string {
  const secret = newsletterSecret()
  if (!secret) throw new Error('NEWSLETTER_SECRET or ADMIN_SESSION_SECRET (32+ characters) is not set')
  const exp = purpose === 'confirm' ? now + CONFIRM_TTL_MS : 0
  const payload = Buffer.from(JSON.stringify([purpose, email, exp])).toString('base64url')
  return `${payload}.${sign(secret, payload)}`
}

export function verifyToken(token: string, purpose: TokenPurpose, now = Date.now()): string | null {
  const secret = newsletterSecret()
  if (!secret || typeof token !== 'string' || token.length > 600) return null
  const [payload, sig, ...rest] = token.split('.')
  if (!payload || !sig || rest.length) return null

  const expected = Buffer.from(sign(secret, payload))
  const given = Buffer.from(sig)
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null

  try {
    const [p, email, exp] = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'))
    if (p !== purpose || typeof email !== 'string' || typeof exp !== 'number') return null
    if (exp !== 0 && exp < now) return null
    return email
  } catch {
    return null
  }
}
