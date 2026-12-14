import type { Metadata } from 'next'
import Link from 'next/link'
import NewsletterTokenAction from '@/components/NewsletterTokenAction'
import { verifyToken } from '@/lib/newsletter-token'

export const metadata: Metadata = { title: 'Unsubscribe', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function UnsubscribePage(props: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await props.searchParams
  const email = token ? verifyToken(token, 'unsubscribe') : null

  return (
    <div className="max-w-xl mx-auto space-y-4 py-8">
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Unsubscribe</h1>
      {email && token ? (
        <>
          <p className="text-slate-700 dark:text-slate-300">
            Stop all Ethiopian Today emails to <strong>{email}</strong>.
          </p>
          <NewsletterTokenAction action="unsubscribe" token={token} label="Unsubscribe" />
        </>
      ) : (
        <p className="text-slate-700 dark:text-slate-300">
          This link is not valid. To unsubscribe, <Link href="/contact" className="text-blue-600 hover:underline">contact us</Link> from the address that receives the emails.
        </p>
      )}
    </div>
  )
}
