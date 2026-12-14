const RESEND_URL = 'https://api.resend.com/emails'

export type Email = { to: string; subject: string; text: string; html: string }

export function isMailerConfigured(): boolean {
  return !!process.env.RESEND_API_KEY && !!process.env.NEWSLETTER_FROM
}

export async function sendEmail(mail: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY
  const from = process.env.NEWSLETTER_FROM
  if (!key || !from) throw new Error('RESEND_API_KEY and NEWSLETTER_FROM are not set')

  const res = await fetch(RESEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error(`Email provider returned ${res.status}`)
}
