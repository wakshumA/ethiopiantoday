'use client'

import { useState } from 'react'
import type { Draft } from '@/lib/drafts'
import type { DraftValidation } from '@/lib/article-validation'

const CATEGORIES = ['Economic News', 'Exchange Rates', 'Finance Tips']

type Action = 'submit' | 'approve' | 'reject' | 'reopen' | 'publish'

const ACTIONS_BY_STATUS: Record<string, { action: Action; label: string }[]> = {
  draft: [{ action: 'submit', label: 'Submit for review' }, { action: 'reject', label: 'Reject' }],
  in_review: [{ action: 'approve', label: 'Approve' }, { action: 'reject', label: 'Reject' }, { action: 'reopen', label: 'Back to draft' }],
  approved: [{ action: 'publish', label: 'Publish to website' }, { action: 'reject', label: 'Reject' }, { action: 'reopen', label: 'Back to draft' }],
  rejected: [{ action: 'reopen', label: 'Reopen as draft' }],
  published: [],
}

export default function DraftEditor({
  initialDraft,
  initialValidation,
}: {
  initialDraft: Draft
  initialValidation: DraftValidation
}) {
  const [draft, setDraft] = useState(initialDraft)
  const [validation, setValidation] = useState(initialValidation)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const locked = draft.status === 'published'

  function update<K extends 'title' | 'excerpt' | 'body' | 'category'>(key: K, value: string) {
    setDraft((d) => ({ ...d, [key]: value }))
    setDirty(true)
  }

  async function call(url: string, init: RequestInit) {
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json' } })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setMessage({ type: 'error', text: data.error || 'Request failed' })
        return null
      }
      setDraft(data.draft)
      setValidation(data.validation)
      return data
    } catch {
      setMessage({ type: 'error', text: 'Network error' })
      return null
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    const data = await call(`/api/admin/drafts/${draft.id}`, {
      method: 'PUT',
      body: JSON.stringify({ title: draft.title, excerpt: draft.excerpt, body: draft.body, category: draft.category, tags: draft.tags }),
    })
    if (data) {
      setDirty(false)
      setMessage({ type: 'ok', text: 'Saved. Editing returns an article to draft status.' })
    }
  }

  async function run(action: Action) {
    let reason: string | undefined
    if (action === 'reject') reason = window.prompt('Reason for rejecting (optional)') ?? undefined
    if (action === 'publish' && !window.confirm('Publish this article to the public website?')) return
    const data = await call(`/api/admin/drafts/${draft.id}/action`, { method: 'POST', body: JSON.stringify({ action, reason }) })
    if (data) setMessage({ type: 'ok', text: `Done: ${action}` })
  }

  const input = 'mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent px-3 py-2 text-sm'

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">{draft.status.replace('_', ' ')}</span>
          <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
            {draft.kind === 'ai_generated' ? `AI-generated (${draft.provider?.name} ${draft.provider?.model})` : 'Manual'}
          </span>
          {draft.publishedId && (
            <a href={`/blog/${draft.publishedId}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">View published article</a>
          )}
        </div>

        {draft.rejectionReason && <p className="text-sm text-red-600">Rejected: {draft.rejectionReason}</p>}

        <label className="block text-sm">
          Title <span className="text-xs text-slate-500">({draft.title.length}/60 recommended for search)</span>
          <input className={input} value={draft.title} disabled={locked} onChange={(e) => update('title', e.target.value)} />
        </label>
        <label className="block text-sm">
          Description <span className="text-xs text-slate-500">({draft.excerpt.length}/160 recommended)</span>
          <textarea className={input} rows={2} value={draft.excerpt} disabled={locked} onChange={(e) => update('excerpt', e.target.value)} />
        </label>
        <label className="block text-sm">
          Category
          <select className={input} value={draft.category} disabled={locked} onChange={(e) => update('category', e.target.value)}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          Body (Markdown, cite sources as [1], [2])
          <textarea className={`${input} font-mono`} rows={16} value={draft.body} disabled={locked} onChange={(e) => update('body', e.target.value)} />
        </label>

        {message && (
          <p role={message.type === 'error' ? 'alert' : 'status'} className={`text-sm ${message.type === 'error' ? 'text-red-600' : 'text-green-600'}`}>
            {message.text}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {!locked && (
            <button onClick={save} disabled={busy || !dirty} className="rounded-lg bg-slate-800 text-white px-4 py-2 text-sm disabled:opacity-50">
              Save changes
            </button>
          )}
          {ACTIONS_BY_STATUS[draft.status]?.map((a) => (
            <button
              key={a.action}
              onClick={() => run(a.action)}
              disabled={busy || dirty}
              title={dirty ? 'Save your changes first' : undefined}
              className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm disabled:opacity-50"
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      <aside className="space-y-4">
        <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700">
          <h2 className="font-semibold text-sm mb-2">Checks</h2>
          {validation.publishable ? (
            <p className="text-sm text-green-600">All checks pass ({validation.citationCount} cited sources).</p>
          ) : (
            <ul className="text-sm text-red-600 list-disc pl-4 space-y-1">
              {validation.errors.map((e) => <li key={e}>{e}</li>)}
            </ul>
          )}
        </section>
        <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700">
          <h2 className="font-semibold text-sm mb-2">Sources</h2>
          <ol className="text-sm space-y-2 list-decimal pl-4">
            {draft.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">{s.title}</a>
                <span className="block text-xs text-slate-500">{s.source} · {s.publishedAt.slice(0, 10)}</span>
              </li>
            ))}
          </ol>
        </section>
      </aside>
    </div>
  )
}
