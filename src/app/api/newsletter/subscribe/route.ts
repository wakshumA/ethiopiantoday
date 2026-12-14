import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { isMailerConfigured, sendEmail } from '@/lib/email'
import { newsletterSecret } from '@/lib/newsletter-token'
import {
  allowSignupAttempt,
  cancelPending,
  confirmationEmail,
  normalizeEmail,
  requestSubscription,
  subscriberCounts,
} from '@/lib/newsletter'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const BodySchema = z.object({ email: z.string().max(254) })

export async function POST(request: Request) {
  const parsed = BodySchema.safeParse(await request.json().catch(() => null))
  const email = parsed.success ? normalizeEmail(parsed.data.email) : null
  if (!email) return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 })

  // Without a way to send the confirmation, a signup could never be confirmed, so it is not accepted.
  if (!isMailerConfigured() || !newsletterSecret()) {
    return NextResponse.json({ error: 'Newsletter sign-up is not open yet. Please check back soon.' }, { status: 503 })
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (!allowSignupAttempt(ip)) {
    return NextResponse.json({ error: 'Too many attempts. Please try again later.' }, { status: 429 })
  }

  if (requestSubscription(email)) {
    try {
      await sendEmail(confirmationEmail(email))
    } catch (e) {
      console.error('[Newsletter] Confirmation email failed:', e instanceof Error ? e.message : e)
      cancelPending(email)
      return NextResponse.json({ error: 'We could not send the confirmation email. Please try again later.' }, { status: 502 })
    }
  }

  // The same answer whether or not the address was already known, so the form cannot be used to probe the list.
  return NextResponse.json({
    success: true,
    message: 'Check your inbox for a confirmation link. You are subscribed only after you click it.',
  })
}

// Counts only; the list itself is never exposed over HTTP.
export async function GET(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  return NextResponse.json(subscriberCounts())
}
