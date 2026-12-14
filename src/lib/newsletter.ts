import fs from 'fs'
import path from 'path'
import { getSiteUrl } from '@/lib/blog'
import { contentDir } from '@/lib/drafts'
import type { Email } from '@/lib/email'
import { createToken } from '@/lib/newsletter-token'

export type SubscriberStatus = 'pending' | 'confirmed' | 'unsubscribed'
export type Subscriber = {
  email: string
  status: SubscriberStatus
  requestedAt: string
  confirmedAt?: string
  unsubscribedAt?: string
}

export const RESEND_COOLDOWN_MS = 10 * 60 * 1000
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const email = raw.trim().toLowerCase()
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null
}

function file() {
  return path.join(contentDir(), 'newsletter', 'subscribers.json')
}

function load(): Record<string, Subscriber> {
  try {
    return JSON.parse(fs.readFileSync(file(), 'utf-8'))
  } catch {
    return {}
  }
}

function save(data: Record<string, Subscriber>) {
  fs.mkdirSync(path.dirname(file()), { recursive: true })
  const tmp = `${file()}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2))
  fs.renameSync(tmp, file())
}

// Returns true when a confirmation email should be sent.
export function requestSubscription(email: string, now = Date.now()): boolean {
  const data = load()
  const cur = data[email]
  if (cur?.status === 'confirmed') return false
  // A repeat request within the cooldown is ignored so the form cannot be used to flood an inbox.
  if (cur?.status === 'pending' && now - Date.parse(cur.requestedAt) < RESEND_COOLDOWN_MS) return false
  data[email] = { email, status: 'pending', requestedAt: new Date(now).toISOString() }
  save(data)
  return true
}

// Lets the person retry straight away when the confirmation email could not be sent.
export function cancelPending(email: string) {
  const data = load()
  if (data[email]?.status !== 'pending') return
  delete data[email]
  save(data)
}

export type ConfirmResult = 'confirmed' | 'already' | 'invalid'

export function confirmSubscription(email: string, now = Date.now()): ConfirmResult {
  const data = load()
  const cur = data[email]
  if (!cur) return 'invalid'
  if (cur.status === 'confirmed') return 'already'
  // Someone who opted out after asking must ask again rather than be re-enrolled by an old link.
  if (cur.status !== 'pending') return 'invalid'
  data[email] = { ...cur, status: 'confirmed', confirmedAt: new Date(now).toISOString() }
  save(data)
  return 'confirmed'
}

export function unsubscribe(email: string, now = Date.now()) {
  const data = load()
  const cur = data[email]
  if (!cur || cur.status === 'unsubscribed') return
  data[email] = { ...cur, status: 'unsubscribed', unsubscribedAt: new Date(now).toISOString() }
  save(data)
}

export function subscriberCounts(): Record<SubscriberStatus, number> {
  const counts = { pending: 0, confirmed: 0, unsubscribed: 0 }
  for (const s of Object.values(load())) counts[s.status]++
  return counts
}

export function confirmUrl(email: string, now = Date.now()): string {
  return `${getSiteUrl()}/newsletter/confirm?token=${encodeURIComponent(createToken('confirm', email, now))}`
}

// For the footer of every newsletter email sent in future.
export function unsubscribeUrl(email: string): string {
  return `${getSiteUrl()}/newsletter/unsubscribe?token=${encodeURIComponent(createToken('unsubscribe', email))}`
}

export function confirmationEmail(email: string, now = Date.now()): Email {
  const link = confirmUrl(email, now)
  return {
    to: email,
    subject: 'Please confirm your subscription to Ethiopian Today',
    text: `Someone, hopefully you, asked to receive Ethiopian Today updates at this address.\n\nTo confirm, open this link (valid for 7 days):\n${link}\n\nIf you did not ask for this, ignore this email and you will not be subscribed.`,
    html: `<p>Someone, hopefully you, asked to receive Ethiopian Today updates at this address.</p><p><a href="${link}">Confirm my subscription</a> (valid for 7 days)</p><p>If you did not ask for this, ignore this email and you will not be subscribed.</p>`,
  }
}

// Signup attempts per IP, in memory (resets on restart).
const attempts = new Map<string, number[]>()
export const MAX_ATTEMPTS_PER_HOUR = 5

export function allowSignupAttempt(ip: string, now = Date.now()): boolean {
  const recent = (attempts.get(ip) ?? []).filter((t) => now - t < 3600_000)
  if (recent.length >= MAX_ATTEMPTS_PER_HOUR) {
    attempts.set(ip, recent)
    return false
  }
  recent.push(now)
  attempts.set(ip, recent)
  return true
}

export function resetSignupAttempts() {
  attempts.clear()
}
