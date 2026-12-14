'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

type NewsRow = { id: string; title: string; source: string; category: string; publishedAt: string }
type DraftRow = { id: string; title: string; status: string; kind: string; updatedAt: string }

const MAX_SOURCES = 5

export default function ArticleStudio({
  news,
  drafts,
  indicators,
}: {
  news: NewsRow[]
  drafts: DraftRow[]
  indicators: { slug: string; label: string }[]
}) {
  const router = useRouter()
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [code, setCode] = useState('USD')
  const [days, setDays] = useState(30)
  const [indicator, setIndicator] = useState(indicators[0]?.slug ?? '')
  const [economyError, setEconomyError] = useState<string | null>(null)

  function toggle(id: string) {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < MAX_SOURCES ? [...cur, id] : cur))
  }

  async function generate() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceIds: selected }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Generation failed')
        return
      }
      router.push(`/admin/ai-studio/articles/${data.draft.id}`)
    } catch {
      setError('Network error')
    } finally {
      setBusy(false)
    }
  }

  async function generateAnalysis() {
    setBusy(true)
    setAnalysisError(null)
    try {
      const res = await fetch('/api/admin/drafts/analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, days }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setAnalysisError(data.error || 'Generation failed')
        return
      }
      router.push(`/admin/ai-studio/articles/${data.draft.id}`)
    } catch {
      setAnalysisError('Network error')
    } finally {
      setBusy(false)
    }
  }

  async function generateEconomy() {
    setBusy(true)
    setEconomyError(null)
    try {
      const res = await fetch('/api/admin/drafts/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: indicator }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setEconomyError(data.error || 'Generation failed')
        return
      }
      router.push(`/admin/ai-studio/articles/${data.draft.id}`)
    } catch {
      setEconomyError('Network error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <section className="lg:col-span-2 p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 space-y-3">
        <h2 className="font-semibold text-slate-900 dark:text-white">New exchange-rate explanation</h2>
        <p className="text-xs text-slate-500">
          Built from NBE published rates, the reported parallel-market rate and related news. The AI may only use those figures, and
          the checks block publishing if it adds a number that is not in them. Descriptions of the past only, no forecasts.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select value={code} onChange={(e) => setCode(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent px-2 py-1.5">
            {['USD', 'EUR', 'GBP'].map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent px-2 py-1.5">
            {[7, 30, 90].map((d) => <option key={d} value={d}>{d} days</option>)}
          </select>
          <button
            onClick={generateAnalysis}
            disabled={busy}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold px-4 py-1.5"
          >
            {busy ? 'Working…' : 'Generate explanation'}
          </button>
        </div>
        {analysisError && <p role="alert" className="text-sm text-red-600">{analysisError}</p>}
      </section>

      <section className="lg:col-span-2 p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 space-y-3">
        <h2 className="font-semibold text-slate-900 dark:text-white">New economic indicator explainer</h2>
        <p className="text-xs text-slate-500">
          Built from World Bank published statistics and related news. The AI may only use those figures, and the checks block
          publishing if it adds a number that is not in them. Descriptions of past years only, no forecasts.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select value={indicator} onChange={(e) => setIndicator(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent px-2 py-1.5">
            {indicators.map((o) => <option key={o.slug} value={o.slug}>{o.label}</option>)}
          </select>
          <button
            onClick={generateEconomy}
            disabled={busy}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold px-4 py-1.5"
          >
            {busy ? 'Working…' : 'Generate explainer'}
          </button>
        </div>
        {economyError && <p role="alert" className="text-sm text-red-600">{economyError}</p>}
      </section>

      <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 space-y-3">
        <h2 className="font-semibold text-slate-900 dark:text-white">New draft from news (pick up to {MAX_SOURCES})</h2>
        <p className="text-xs text-slate-500">
          The AI may only use facts and numbers from the selected stories. Every draft needs your review before it can be published.
        </p>
        <ul className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700">
          {news.length === 0 && <li className="py-2 text-sm text-slate-500">No news available right now.</li>}
          {news.map((n) => (
            <li key={n.id} className="py-2">
              <label className="flex gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={selected.includes(n.id)} onChange={() => toggle(n.id)} className="mt-1" />
                <span>
                  <span className="text-slate-900 dark:text-slate-100">{n.title}</span>
                  <span className="block text-xs text-slate-500">{n.source} · {n.category} · {n.publishedAt.slice(0, 10)}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button
          onClick={generate}
          disabled={busy || selected.length === 0}
          className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold px-4 py-2"
        >
          {busy ? 'Generating…' : `Generate draft (${selected.length})`}
        </button>
      </section>

      <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 space-y-3">
        <h2 className="font-semibold text-slate-900 dark:text-white">Drafts</h2>
        {drafts.length === 0 ? (
          <p className="text-sm text-slate-500">No drafts yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {drafts.map((d) => (
              <li key={d.id} className="py-2 flex items-center justify-between gap-3">
                <Link href={`/admin/ai-studio/articles/${d.id}`} className="text-sm text-blue-600 hover:underline line-clamp-2">
                  {d.title}
                </Link>
                <span className="shrink-0 text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700">{d.status.replace('_', ' ')}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
