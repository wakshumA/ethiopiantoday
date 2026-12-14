'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

type Tools = { ffmpeg: boolean; chrome: boolean; tts: string | null }
type DraftRow = { id: string; title: string; status: string }
type VideoRow = { id: string; title: string; status: string; format: string; updatedAt: string }

const sel = 'rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent px-2 py-1.5 text-sm'

export default function VideoStudio({ tools, drafts, videos }: { tools: Tools; drafts: DraftRow[]; videos: VideoRow[] }) {
  const router = useRouter()
  const [draftId, setDraftId] = useState(drafts[0]?.id ?? '')
  const [format, setFormat] = useState('landscape')
  const [withChart, setWithChart] = useState(false)
  const [code, setCode] = useState('USD')
  const [days, setDays] = useState(30)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draftId, format, chart: withChart ? { code, days } : undefined }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Could not create the script')
        return
      }
      router.push(`/admin/ai-studio/videos/${data.video.id}`)
    } catch {
      setError('Network error')
    } finally {
      setBusy(false)
    }
  }

  const canRender = tools.ffmpeg && tools.chrome

  return (
    <div className="space-y-6">
      <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 text-sm space-y-1">
        <h2 className="font-semibold text-slate-900 dark:text-white">Rendering on this server</h2>
        <ul className="grid sm:grid-cols-3 gap-1">
          <li>ffmpeg: <span className={tools.ffmpeg ? 'text-green-600' : 'text-red-600'}>{tools.ffmpeg ? 'available' : 'missing'}</span></li>
          <li>Chrome (slides): <span className={tools.chrome ? 'text-green-600' : 'text-red-600'}>{tools.chrome ? 'available' : 'missing'}</span></li>
          <li>Narration voice: <span className={tools.tts ? 'text-green-600' : 'text-amber-600'}>{tools.tts ?? 'none (silent, captions only)'}</span></li>
        </ul>
        {!canRender && <p className="text-xs text-amber-700">Scripts can be written here, but rendering needs a machine with ffmpeg and Chrome.</p>}
      </section>

      <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 space-y-3">
        <h2 className="font-semibold text-slate-900 dark:text-white">New video from an article</h2>
        <p className="text-xs text-slate-500">
          The AI writes scenes from the article only, and every number is checked against the article and its sources. A sources slide and a
          synthetic-voice notice are added automatically.
        </p>
        {drafts.length === 0 ? (
          <p className="text-sm text-slate-500">Create an article draft first.</p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <select value={draftId} onChange={(e) => setDraftId(e.target.value)} className={`${sel} max-w-md`}>
              {drafts.map((d) => <option key={d.id} value={d.id}>{d.title.slice(0, 70)} ({d.status.replace('_', ' ')})</option>)}
            </select>
            <select value={format} onChange={(e) => setFormat(e.target.value)} className={sel}>
              <option value="landscape">Landscape 16:9</option>
              <option value="vertical">Vertical 9:16</option>
            </select>
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={withChart} onChange={(e) => setWithChart(e.target.checked)} /> NBE chart
            </label>
            {withChart && (
              <>
                <select value={code} onChange={(e) => setCode(e.target.value)} className={sel}>
                  {['USD', 'EUR', 'GBP'].map((c) => <option key={c}>{c}</option>)}
                </select>
                <select value={days} onChange={(e) => setDays(Number(e.target.value))} className={sel}>
                  {[7, 30, 90].map((d) => <option key={d} value={d}>{d} days</option>)}
                </select>
              </>
            )}
            <button onClick={create} disabled={busy || !draftId} className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold px-4 py-1.5 text-sm">
              {busy ? 'Writing script…' : 'Write script'}
            </button>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </section>

      <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700">
        <h2 className="font-semibold mb-2 text-slate-900 dark:text-white">Videos</h2>
        {videos.length === 0 ? (
          <p className="text-sm text-slate-500">No videos yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {videos.map((v) => (
              <li key={v.id} className="py-2 flex items-center justify-between gap-3">
                <Link href={`/admin/ai-studio/videos/${v.id}`} className="text-sm text-blue-600 hover:underline line-clamp-2">{v.title}</Link>
                <span className="shrink-0 text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700">{v.status} · {v.format}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
