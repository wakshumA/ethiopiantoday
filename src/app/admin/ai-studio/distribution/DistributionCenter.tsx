'use client'

import { useState } from 'react'
import { ARTICLE_CHANNELS, VIDEO_CHANNELS } from '@/lib/distribution/compose'
import type { Channel, Distribution } from '@/lib/distribution/store'

type Item = { id: string; title: string; format?: string }

const field = 'mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent px-3 py-2 text-sm'
const sel = 'rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent px-2 py-1.5 text-sm'
const LABEL: Record<Channel, string> = { telegram: 'Telegram', youtube: 'YouTube', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', x: 'X' }

function Card({ d, onChange, telegramConfigured }: { d: Distribution; onChange: (d: Distribution) => void; telegramConfigured: boolean }) {
  const [draft, setDraft] = useState({ title: d.title, body: d.body })
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)
  const editable = d.status === 'prepared'
  const dirty = draft.title !== d.title || draft.body !== d.body
  const manual = d.channel !== 'telegram'

  async function call(path: string, method: string, body: unknown) {
    setBusy(true)
    setMsg(null)
    try {
      const res = await fetch(`/api/admin/distribution/${d.id}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (data.distribution) onChange(data.distribution)
      if (!res.ok) {
        setMsg({ type: 'error', text: data.error || 'Request failed' })
        return false
      }
      return true
    } catch {
      setMsg({ type: 'error', text: 'Network error' })
      return false
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    if (await call('', 'PUT', { title: draft.title, body: draft.body })) setMsg({ type: 'ok', text: 'Saved' })
  }
  const copy = (text: string) => navigator.clipboard?.writeText(text)

  return (
    <li className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-medium">{LABEL[d.channel]}</span>
        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700">{d.kind}</span>
        <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">{d.status}</span>
        {d.externalUrl && <a href={d.externalUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">View post</a>}
        {d.publishedAt && <span className="text-slate-500">{d.publishedAt.slice(0, 16).replace('T', ' ')} UTC</span>}
      </div>
      <p className="text-sm font-medium text-slate-900 dark:text-white">{d.title}</p>
      {d.error && <p role="alert" className="text-sm text-red-600">{d.error}</p>}

      <details open={editable}>
        <summary className="text-sm cursor-pointer text-slate-600 dark:text-slate-300">{editable ? 'Edit and send' : 'Details'}</summary>
        <div className="mt-2 space-y-2">
          {d.notes.length > 0 && (
            <ul className="text-xs text-amber-800 dark:text-amber-300 list-disc pl-4 space-y-0.5">{d.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          )}
          {(d.channel === 'youtube' || d.channel === 'facebook') && (
            <label className="block text-sm">
              Title
              <input className={field} value={draft.title} disabled={!editable} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </label>
          )}
          <label className="block text-sm">
            {d.channel === 'youtube' ? 'Description' : 'Post text'} <span className="text-xs text-slate-500">({draft.body.length} characters)</span>
            <textarea className={`${field} font-mono`} rows={10} value={draft.body} disabled={!editable} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          </label>
          <div className="flex flex-wrap gap-2 text-sm">
            <button onClick={() => copy(draft.body)} className="rounded border border-slate-300 dark:border-slate-600 px-2 py-1">Copy text</button>
            {d.channel === 'youtube' && <button onClick={() => copy(draft.title)} className="rounded border border-slate-300 dark:border-slate-600 px-2 py-1">Copy title</button>}
            {d.kind === 'video' && manual && (
              <>
                <a className="text-blue-600 hover:underline px-1 py-1" href={`/api/admin/videos/${d.refId}/file/video.mp4`} download>Download video</a>
                <a className="text-blue-600 hover:underline px-1 py-1" href={`/api/admin/videos/${d.refId}/file/thumbnail.png`} download>Thumbnail</a>
                <a className="text-blue-600 hover:underline px-1 py-1" href={`/api/admin/videos/${d.refId}/file/captions.srt`} download>Captions</a>
              </>
            )}
          </div>

          {msg && <p role={msg.type === 'error' ? 'alert' : 'status'} className={`text-sm ${msg.type === 'error' ? 'text-red-600' : 'text-green-600'}`}>{msg.text}</p>}

          <div className="flex flex-wrap items-center gap-2">
            {editable && <button onClick={save} disabled={busy || !dirty} className="rounded-lg bg-slate-800 text-white px-3 py-1.5 text-sm disabled:opacity-50">Save text</button>}
            {!manual && (d.status === 'prepared' || d.status === 'failed') && (
              <button
                onClick={() => window.confirm('Post this to the public Telegram channel now?') && call('/action', 'POST', { action: 'send' })}
                disabled={busy || dirty || !telegramConfigured}
                title={!telegramConfigured ? 'Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL' : dirty ? 'Save your changes first' : undefined}
                className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-sm disabled:opacity-50"
              >
                {busy ? 'Sending…' : d.status === 'failed' ? 'Retry send' : 'Approve and send'}
              </button>
            )}
            {manual && (d.status === 'prepared' || d.status === 'failed') && (
              <>
                <input className={`${sel} min-w-[16rem]`} placeholder="https:// link to the live post" value={url} onChange={(e) => setUrl(e.target.value)} />
                <button onClick={() => call('/action', 'POST', { action: 'mark_posted', url })} disabled={busy || !url} className="rounded-lg bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 text-sm disabled:opacity-50">Mark as posted</button>
              </>
            )}
            {(d.status === 'prepared' || d.status === 'failed') && (
              <button onClick={() => call('/action', 'POST', { action: 'cancel' })} disabled={busy} className="rounded-lg border border-red-300 text-red-600 px-3 py-1.5 text-sm">Cancel</button>
            )}
          </div>
        </div>
      </details>
    </li>
  )
}

export default function DistributionCenter({
  telegramConfigured,
  articles,
  videos,
  initial,
}: {
  telegramConfigured: boolean
  articles: Item[]
  videos: Item[]
  initial: Distribution[]
}) {
  const [items, setItems] = useState(initial)
  const [kind, setKind] = useState<'article' | 'video'>(articles.length ? 'article' : 'video')
  const pool = kind === 'article' ? articles : videos
  const [refId, setRefId] = useState(pool[0]?.id ?? '')
  const channels = kind === 'article' ? ARTICLE_CHANNELS : VIDEO_CHANNELS
  const [channel, setChannel] = useState<Channel>(channels[0])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function changeKind(k: 'article' | 'video') {
    setKind(k)
    setRefId((k === 'article' ? articles : videos)[0]?.id ?? '')
    setChannel((k === 'article' ? ARTICLE_CHANNELS : VIDEO_CHANNELS)[0])
  }

  async function prepare() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/distribution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel, kind, refId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Could not prepare the post')
        return
      }
      setItems((cur) => [data.distribution, ...cur])
    } catch {
      setError('Network error')
    } finally {
      setBusy(false)
    }
  }

  const replace = (d: Distribution) => setItems((cur) => cur.map((x) => (x.id === d.id ? d : x)))

  return (
    <div className="space-y-6">
      <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 text-sm space-y-1">
        <h2 className="font-semibold text-slate-900 dark:text-white">Channels</h2>
        <p>Telegram: <span className={telegramConfigured ? 'text-green-600' : 'text-amber-600'}>{telegramConfigured ? 'connected (posts from here)' : 'not configured'}</span></p>
        <p className="text-xs text-slate-500">
          YouTube, Facebook, Instagram, TikTok and X need app approval from each platform, so they are prepared here for you to post by hand and then
          recorded with the link. Nothing is posted anywhere without your click.
        </p>
      </section>

      <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 space-y-3">
        <h2 className="font-semibold text-slate-900 dark:text-white">Prepare a post</h2>
        <p className="text-xs text-slate-500">Only published articles and approved videos can be shared.</p>
        {articles.length === 0 && videos.length === 0 ? (
          <p className="text-sm text-slate-500">Publish an article or approve a video first.</p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <select value={kind} onChange={(e) => changeKind(e.target.value as 'article' | 'video')} className={sel}>
              <option value="article" disabled={articles.length === 0}>Article</option>
              <option value="video" disabled={videos.length === 0}>Video</option>
            </select>
            <select value={refId} onChange={(e) => setRefId(e.target.value)} className={`${sel} max-w-md`}>
              {pool.map((p) => <option key={p.id} value={p.id}>{p.title.slice(0, 70)}{p.format ? ` (${p.format})` : ''}</option>)}
            </select>
            <select value={channel} onChange={(e) => setChannel(e.target.value as Channel)} className={sel}>
              {channels.map((c) => <option key={c} value={c}>{LABEL[c]}</option>)}
            </select>
            <button onClick={prepare} disabled={busy || !refId} className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold px-4 py-1.5 text-sm">
              {busy ? 'Preparing…' : 'Prepare'}
            </button>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900 dark:text-white">Posts</h2>
        {items.length === 0 ? <p className="text-sm text-slate-500">Nothing prepared yet.</p> : (
          <ul className="space-y-3">{items.map((d) => <Card key={d.id} d={d} onChange={replace} telegramConfigured={telegramConfigured} />)}</ul>
        )}
      </section>
    </div>
  )
}
