'use client'

import { useState } from 'react'
import type { SearchResearchReport } from '@/lib/search-research'

export default function SearchResearchConsole() {
  const [report, setReport] = useState<SearchResearchReport | null>(null)
  const [postText, setPostText] = useState('')
  const [researching, setResearching] = useState(false)
  const [posting, setPosting] = useState(false)
  const [message, setMessage] = useState('')
  const [postUrl, setPostUrl] = useState('')

  const runResearch = async () => {
    setResearching(true)
    setMessage('')
    setPostUrl('')
    try {
      const response = await fetch('/api/admin/x-research', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Search research failed')
      setReport(data as SearchResearchReport)
      setPostText(data.suggestedPost)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Search research failed')
    } finally {
      setResearching(false)
    }
  }

  const publishToX = async () => {
    setPosting(true)
    setMessage('')
    setPostUrl('')
    try {
      const response = await fetch('/api/admin/x-research/post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: postText }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not post to X')
      setMessage('Posted to X.')
      setPostUrl(data.url || '')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not post to X')
    } finally {
      setPosting(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 dark:border-slate-800 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase text-teal-700 dark:text-teal-300">Research Center</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900 dark:text-white">Search Trends for X</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Review autocomplete suggestions from Ethiopia and diaspora markets.</p>
        </div>
        <button type="button" onClick={runResearch} disabled={researching} className="rounded-md bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-wait disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500">
          {researching ? 'Researching…' : 'Run search research'}
        </button>
      </header>

      {message && (
        <div role="status" className={`rounded-md border px-4 py-3 text-sm ${postUrl ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200' : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'}`}>
          {message}{postUrl && <a className="ml-2 font-semibold underline" href={postUrl} target="_blank" rel="noopener noreferrer">View post</a>}
        </div>
      )}

      {report ? (
        <>
          <section className="space-y-3" aria-label="Search research findings">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Observed themes</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">{report.source} · {new Date(report.observedAt).toLocaleString()}</span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {report.observations.map((observation) => (
                <article key={`${observation.geo}-${observation.seed}`} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/40">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{observation.region} · “{observation.seed}”</h3>
                  {observation.suggestions.length > 0 ? (
                    <ul className="mt-2 space-y-1 text-sm text-slate-600 dark:text-slate-300">
                      {observation.suggestions.map((suggestion) => <li key={suggestion}>• {suggestion}</li>)}
                    </ul>
                  ) : <p className="mt-2 text-sm text-slate-500">No suggestions returned for this query.</p>}
                </article>
              ))}
            </div>
          </section>

          {report.utilityIdeas.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Utility opportunities</h2>
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
                {report.utilityIdeas.map((idea) => <li key={idea}>{idea}</li>)}
              </ul>
            </section>
          )}

          <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">X post draft</h2>
              <span className={`text-xs tabular-nums ${postText.length > 280 ? 'text-rose-700 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>{postText.length}/280</span>
            </div>
            <textarea
              value={postText}
              onChange={(event) => setPostText(event.target.value)}
              maxLength={280}
              rows={5}
              aria-label="Edit X research post"
              className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm leading-relaxed text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-600 dark:bg-slate-950 dark:text-white"
            />
            <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-300">
              Autocomplete suggestions show possible topics; they are not search-volume rankings or proof of demand. Review the wording before posting.
            </p>
            <div className="flex justify-end">
              <button type="button" onClick={publishToX} disabled={posting || Boolean(postUrl) || postText.trim().length === 0 || postText.length > 280} className="rounded-md bg-black px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-slate-200">
                {posting ? 'Posting…' : postUrl ? 'Posted to X' : 'Post approved draft to X'}
              </button>
            </div>
          </section>
        </>
      ) : (
        <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Run research to collect current autocomplete suggestions. Nothing is posted until you review and approve the draft.
        </p>
      )}
    </div>
  )
}