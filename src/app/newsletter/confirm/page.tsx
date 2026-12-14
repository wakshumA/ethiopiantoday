import type { Metadata } from 'next'
import Link from 'next/link'
import NewsletterTokenAction from '@/components/NewsletterTokenAction'
import { verifyToken } from '@/lib/newsletter-token'

export const metadata: Metadata = { title: 'Confirm your subscription', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function ConfirmPage(props: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await props.searchParams
  const email = token ? verifyToken(token, 'confirm') : null

  return (
    <div className="max-w-xl mx-auto space-y-4 py-8">
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Confirm your subscription</h1>
      {email && token ? (
        <>
          <p className="text-slate-700 dark:text-slate-300">
            Confirm that <strong>{email}</strong> should receive Ethiopian Today email updates. You can unsubscribe from any email.
          </p>
          <NewsletterTokenAction action="confirm" token={token} label="Confirm subscription" />
        </>
      ) : (
        <p className="text-slate-700 dark:text-slate-300">
          This link is invalid or has expired. <Link href="/" className="text-blue-600 hover:underline">Sign up again</Link> to get a new one.
        </p>
      )}
    </div>
  )
}
