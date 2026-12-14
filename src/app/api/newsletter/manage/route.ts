import { NextResponse } from 'next/server'
import { z } from 'zod'
import { verifyToken } from '@/lib/newsletter-token'
import { confirmSubscription, unsubscribe } from '@/lib/newsletter'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const BodySchema = z.object({ action: z.enum(['confirm', 'unsubscribe']), token: z.string().max(600) })

// Email links open a page that asks for a click, so mail scanners that fetch links cannot confirm or unsubscribe anyone.
export async function POST(request: Request) {
  const parsed = BodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const { action, token } = parsed.data

  const email = verifyToken(token, action)
  if (!email) {
    return NextResponse.json({ error: 'This link is invalid or has expired. Please sign up again.' }, { status: 400 })
  }

  if (action === 'unsubscribe') {
    unsubscribe(email)
    return NextResponse.json({ message: 'You have been unsubscribed and will not receive further emails.' })
  }

  const result = confirmSubscription(email)
  if (result === 'invalid') {
    return NextResponse.json({ error: 'This link is no longer valid. Please sign up again.' }, { status: 400 })
  }
  return NextResponse.json({
    message: result === 'already' ? 'Your subscription was already confirmed.' : 'Thank you. Your subscription is confirmed.',
  })
}
