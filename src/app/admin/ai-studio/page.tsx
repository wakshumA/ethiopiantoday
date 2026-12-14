import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ADMIN_COOKIE, verifySessionToken } from '@/lib/admin-session'
import { getAllPosts } from '@/lib/blog'
import { listDrafts } from '@/lib/drafts'
import { subscriberCounts } from '@/lib/newsletter'
import { listVideos } from '@/lib/video/store'
import Link from 'next/link'
import LogoutButton from './LogoutButton'

export const dynamic = 'force-dynamic'

const MODULES: { name: string; phase: number | null; href?: string }[] = [
  { name: 'Dashboard', phase: null },
  { name: 'Search Research for X', phase: null, href: '/admin/ai-studio/research' },
  { name: 'Article Studio', phase: null, href: '/admin/ai-studio/articles' },
  { name: 'Exchange Rate Intelligence', phase: 4 },
  { name: 'Video Studio', phase: null, href: '/admin/ai-studio/videos' },
  { name: 'Distribution Center', phase: null, href: '/admin/ai-studio/distribution' },
  { name: 'Settings', phase: 7 },
]

const INTEGRATIONS = [
  'GROQ_API_KEY',
  'OPENAI_API_KEY',
  'AI_PROVIDER',
  'CONTENT_DIR',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_CHANNEL',
  'CRON_SECRET',
  'RESEND_API_KEY',
  'NEWSLETTER_FROM',
  'RATES_ADMIN_KEY',
  'TWITTER_API_KEY',
  'DATABASE_URL',
]

export default async function AiStudioPage() {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value
  if (!(await verifySessionToken(token, process.env.ADMIN_SESSION_SECRET))) {
    redirect('/admin/login')
  }

  const posts = getAllPosts()
  const subscribers = subscriberCounts()
  const byCategory = posts.reduce<Record<string, number>>((acc, p) => {
    const key = p.category || 'Uncategorised'
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})

  const drafts = listDrafts()
  const videos = listVideos()
  const stats = [
    { label: 'Published articles', value: posts.length },
    { label: 'AI drafts generated', value: drafts.filter((d) => d.kind === 'ai_generated').length },
    { label: 'Pending approvals', value: drafts.filter((d) => d.status === 'in_review').length + videos.filter((v) => v.status === 'ready').length },
    { label: 'Published from Studio', value: drafts.filter((d) => d.status === 'published').length },
    { label: 'Confirmed subscribers', value: subscribers.confirmed },
    { label: 'Videos rendered', value: videos.filter((v) => v.files).length },
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">AI Studio</h1>
        <LogoutButton />
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700">
            <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{s.value}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{s.label}</div>
          </div>
        ))}
      </section>

      <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700">
        <h2 className="font-semibold mb-2 text-slate-900 dark:text-white">Articles by category</h2>
        {Object.keys(byCategory).length === 0 ? (
          <p className="text-sm text-slate-500">No articles yet.</p>
        ) : (
          <ul className="text-sm text-slate-700 dark:text-slate-300 space-y-1">
            {Object.entries(byCategory).map(([cat, n]) => (
              <li key={cat}>{cat}: {n}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700">
        <h2 className="font-semibold mb-2 text-slate-900 dark:text-white">Modules</h2>
        <ul className="grid sm:grid-cols-2 gap-2 text-sm">
          {MODULES.map((m) => (
            <li key={m.name} className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2">
              <span className="text-slate-800 dark:text-slate-200">
                {m.href ? <Link href={m.href} className="text-blue-600 hover:underline">{m.name}</Link> : m.name}
              </span>
              <span className="text-xs text-slate-500">{m.phase === null ? 'Available' : `Planned: Phase ${m.phase}`}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700">
        <h2 className="font-semibold mb-2 text-slate-900 dark:text-white">Configuration status</h2>
        <ul className="grid sm:grid-cols-2 gap-1 text-sm">
          {INTEGRATIONS.map((key) => (
            <li key={key} className="flex items-center justify-between">
              <code className="text-xs">{key}</code>
              <span className={process.env[key] ? 'text-green-600' : 'text-amber-600'}>
                {process.env[key] ? 'configured' : 'not set'}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
