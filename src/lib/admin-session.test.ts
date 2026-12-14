import { describe, expect, it } from 'vitest'
import {
  ADMIN_SESSION_TTL_SECONDS,
  createSessionToken,
  safeEqual,
  verifySessionToken,
} from './admin-session'

const SECRET = 'a'.repeat(32)

describe('admin session token', () => {
  it('accepts a freshly created token', async () => {
    const token = await createSessionToken(SECRET)
    expect(await verifySessionToken(token, SECRET)).toBe(true)
  })

  it('rejects an expired token', async () => {
    const now = Date.now()
    const token = await createSessionToken(SECRET, now)
    const later = now + (ADMIN_SESSION_TTL_SECONDS + 1) * 1000
    expect(await verifySessionToken(token, SECRET, later)).toBe(false)
  })

  it('rejects a token signed with another secret', async () => {
    const token = await createSessionToken('b'.repeat(32))
    expect(await verifySessionToken(token, SECRET)).toBe(false)
  })

  it('rejects a token with a tampered expiry', async () => {
    const token = await createSessionToken(SECRET)
    const [exp, sig] = token.split('.')
    const forged = `${Number(exp) + 100000}.${sig}`
    expect(await verifySessionToken(forged, SECRET)).toBe(false)
  })

  it('rejects malformed tokens and weak or missing secrets', async () => {
    expect(await verifySessionToken(undefined, SECRET)).toBe(false)
    expect(await verifySessionToken('garbage', SECRET)).toBe(false)
    expect(await verifySessionToken('1.2.3', SECRET)).toBe(false)
    const token = await createSessionToken(SECRET)
    expect(await verifySessionToken(token, 'short')).toBe(false)
    expect(await verifySessionToken(token, undefined)).toBe(false)
  })
})

describe('safeEqual', () => {
  it('compares strings of different lengths without throwing', async () => {
    expect(await safeEqual('abc', 'abc')).toBe(true)
    expect(await safeEqual('abc', 'abcd')).toBe(false)
    expect(await safeEqual('', 'x')).toBe(false)
  })
})
