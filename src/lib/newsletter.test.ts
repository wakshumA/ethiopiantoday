import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendEmail } from './email'
import {
  RESEND_COOLDOWN_MS,
  allowSignupAttempt,
  cancelPending,
  confirmSubscription,
  confirmationEmail,
  normalizeEmail,
  requestSubscription,
  resetSignupAttempts,
  subscriberCounts,
  unsubscribe,
  unsubscribeUrl,
} from './newsletter'
import { CONFIRM_TTL_MS, createToken, verifyToken } from './newsletter-token'

const SECRET = 'x'.repeat(40)
let dir: string

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'news-'))
  process.env.CONTENT_DIR = dir
  process.env.NEWSLETTER_SECRET = SECRET
  resetSignupAttempts()
})
afterEach(() => {
  vi.unstubAllGlobals()
  fs.rmSync(dir, { recursive: true, force: true })
  delete process.env.CONTENT_DIR
  delete process.env.NEWSLETTER_SECRET
  delete process.env.RESEND_API_KEY
  delete process.env.NEWSLETTER_FROM
})

describe('tokens', () => {
  it('round-trips for the right purpose only', () => {
    const t = createToken('confirm', 'a@b.co')
    expect(verifyToken(t, 'confirm')).toBe('a@b.co')
    expect(verifyToken(t, 'unsubscribe')).toBeNull()
  })

  it('rejects tampering, a different secret and garbage', () => {
    const t = createToken('confirm', 'a@b.co')
    const [payload, sig] = t.split('.')
    const forged = Buffer.from(JSON.stringify(['confirm', 'evil@x.co', Date.now() + 1e9])).toString('base64url')
    expect(verifyToken(`${forged}.${sig}`, 'confirm')).toBeNull()
    expect(verifyToken(`${payload}.${sig}x`, 'confirm')).toBeNull()
    expect(verifyToken('nonsense', 'confirm')).toBeNull()
    process.env.NEWSLETTER_SECRET = 'y'.repeat(40)
    expect(verifyToken(t, 'confirm')).toBeNull()
  })

  it('expires confirmation links but never unsubscribe links', () => {
    const now = Date.now()
    const c = createToken('confirm', 'a@b.co', now)
    expect(verifyToken(c, 'confirm', now + CONFIRM_TTL_MS - 1000)).toBe('a@b.co')
    expect(verifyToken(c, 'confirm', now + CONFIRM_TTL_MS + 1000)).toBeNull()
    const u = createToken('unsubscribe', 'a@b.co', now)
    expect(verifyToken(u, 'unsubscribe', now + 10 * CONFIRM_TTL_MS)).toBe('a@b.co')
  })

  it('refuses to work with a short or missing secret', () => {
    process.env.NEWSLETTER_SECRET = 'short'
    delete process.env.ADMIN_SESSION_SECRET
    expect(() => createToken('confirm', 'a@b.co')).toThrow()
  })
})

describe('subscription flow', () => {
  const e = 'reader@example.com'

  it('normalises and validates addresses', () => {
    expect(normalizeEmail('  Reader@Example.COM ')).toBe(e)
    expect(normalizeEmail('nope')).toBeNull()
    expect(normalizeEmail(42)).toBeNull()
  })

  it('stays pending until confirmed, and the list is not subscribed before that', () => {
    expect(requestSubscription(e)).toBe(true)
    expect(subscriberCounts()).toEqual({ pending: 1, confirmed: 0, unsubscribed: 0 })
    expect(confirmSubscription(e)).toBe('confirmed')
    expect(confirmSubscription(e)).toBe('already')
    expect(subscriberCounts().confirmed).toBe(1)
  })

  it('does not send again inside the cooldown, or at all once confirmed', () => {
    const t0 = Date.now()
    expect(requestSubscription(e, t0)).toBe(true)
    expect(requestSubscription(e, t0 + 1000)).toBe(false)
    expect(requestSubscription(e, t0 + RESEND_COOLDOWN_MS + 1000)).toBe(true)
    confirmSubscription(e)
    expect(requestSubscription(e, t0 + 10 * RESEND_COOLDOWN_MS)).toBe(false)
  })

  it('cannot confirm an unknown address', () => {
    expect(confirmSubscription('ghost@example.com')).toBe('invalid')
  })

  it('unsubscribes, and an old confirmation link does not re-enrol', () => {
    requestSubscription(e)
    confirmSubscription(e)
    unsubscribe(e)
    expect(subscriberCounts()).toEqual({ pending: 0, confirmed: 0, unsubscribed: 1 })
    expect(confirmSubscription(e)).toBe('invalid')
    expect(requestSubscription(e)).toBe(true)
    expect(confirmSubscription(e)).toBe('confirmed')
  })

  it('lets a failed send be retried straight away', () => {
    requestSubscription(e)
    cancelPending(e)
    expect(requestSubscription(e)).toBe(true)
  })

  it('limits signup attempts per address of origin', () => {
    for (let i = 0; i < 5; i++) expect(allowSignupAttempt('1.2.3.4')).toBe(true)
    expect(allowSignupAttempt('1.2.3.4')).toBe(false)
    expect(allowSignupAttempt('5.6.7.8')).toBe(true)
  })
})

describe('emails', () => {
  it('puts a working confirmation link in the email', () => {
    const mail = confirmationEmail('reader@example.com')
    const token = new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get('token')!
    expect(verifyToken(token, 'confirm')).toBe('reader@example.com')
    expect(mail.text).toContain('ignore this email')
  })

  it('builds a never-expiring unsubscribe link', () => {
    const token = new URL(unsubscribeUrl('reader@example.com')).searchParams.get('token')!
    expect(verifyToken(token, 'unsubscribe', Date.now() + 1e12)).toBe('reader@example.com')
  })

  it('sends through the provider with the configured sender', async () => {
    process.env.RESEND_API_KEY = 'k'
    process.env.NEWSLETTER_FROM = 'Ethiopian Today <hello@example.com>'
    const spy = vi.fn(async () => ({ ok: true, status: 200 }) as Response)
    vi.stubGlobal('fetch', spy)
    await sendEmail({ to: 'a@b.co', subject: 's', text: 't', html: 'h' })
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.resend.com/emails')
    expect(JSON.parse(init.body as string).from).toBe('Ethiopian Today <hello@example.com>')
  })

  it('throws when the provider rejects the message', async () => {
    process.env.RESEND_API_KEY = 'k'
    process.env.NEWSLETTER_FROM = 'x@example.com'
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 403 }) as Response))
    await expect(sendEmail({ to: 'a@b.co', subject: 's', text: 't', html: 'h' })).rejects.toThrow('403')
  })
})
