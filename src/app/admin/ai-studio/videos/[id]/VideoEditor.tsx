'use client'

import { useEffect, useState } from 'react'
import type { ScriptValidation } from '@/lib/video/script'
import type { Scene, SceneVisual, VideoRecord } from '@/lib/video/store'

const VISUALS: SceneVisual[] = ['title', 'text', 'stat', 'chart']

const input = 'mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent px-3 py-2 text-sm'

export default function VideoEditor({
  initialVideo,
  initialValidation,
}: {
  initialVideo: VideoRecord
  initialValidation: ScriptValidation
}) {
  const [video, setVideo] = useState(initialVideo)
  const [validation, setValidation] = useState(initialValidation)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const rendering = video.status === 'rendering'
  const locked = rendering || video.status === 'approved'
  const hasFiles = !!video.files && (video.status === 'ready' || video.status === 'approved')

  // The render runs on the server in the background, so progress is polled from the saved record.
  useEffect(() => {
    if (!rendering) return
    const t = setInterval(async () => {
      const res = await fetch(`/api/admin/videos/${video.id}`)
      if (!res.ok) return
      const data = await res.json()
      setVideo(data.video)
      setValidation(data.validation)
    }, 2000)
    return () => clearInterval(t)
  }, [rendering, video.id])

  function updateScene(i: number, patch: Partial<Scene>) {
    setVideo((v) => ({ ...v, scenes: v.scenes.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) }))
    setDirty(true)
  }

  function moveScene(i: number, dir: -1 | 1) {
    setVideo((v) => {
      const scenes = [...v.scenes]
      const j = i + dir
      if (j < 0 || j >= scenes.length) return v
      ;[scenes[i], scenes[j]] = [scenes[j], scenes[i]]
      return { ...v, scenes }
    })
    setDirty(true)
  }

  function removeScene(i: number) {
    setVideo((v) => ({ ...v, scenes: v.scenes.filter((_, idx) => idx !== i) }))
    setDirty(true)
  }

  function addScene() {
    setVideo((v) => ({ ...v, scenes: [...v.scenes, { visual: 'text', headline: 'New scene', narration: 'Write the narration for this scene.' }] }))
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
      return data
    } catch {
      setMessage({ type: 'error', text: 'Network error' })
      return null
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    const scenes = video.scenes.map((s) => ({ ...s, stat: s.visual === 'stat' ? s.stat : undefined }))
    const data = await call(`/api/admin/videos/${video.id}`, { method: 'PUT', body: JSON.stringify({ title: video.title, scenes }) })
    if (data) {
      setVideo(data.video)
      setValidation(data.validation)
      setDirty(false)
      setMessage({ type: 'ok', text: 'Saved. Editing clears any earlier render, so render again.' })
    }
  }

  async function render() {
    const data = await call(`/api/admin/videos/${video.id}/render`, { method: 'POST', body: '{}' })
    if (data) setVideo((v) => ({ ...v, status: 'rendering', progress: { step: 'Starting', done: 0, total: 1 } }))
  }

  async function act(action: 'approve' | 'reject' | 'reopen') {
    const data = await call(`/api/admin/videos/${video.id}/action`, { method: 'POST', body: JSON.stringify({ action }) })
    if (data) {
      setVideo(data.video)
      setValidation(data.validation)
    }
  }

  const stamp = encodeURIComponent(video.updatedAt)

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">{video.status}</span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700">{video.format}</span>
          {video.provider && <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">Script by AI ({video.provider.model})</span>}
          {video.tts && <span className="text-slate-500">Voice: {video.tts.name}{video.tts.voice ? ` (${video.tts.voice})` : ''}</span>}
        </div>

        <label className="block text-sm">
          Video title
          <input className={input} value={video.title} disabled={locked} onChange={(e) => { setVideo({ ...video, title: e.target.value }); setDirty(true) }} />
        </label>

        <ol className="space-y-3">
          {video.scenes.map((s, i) => (
            <li key={i} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">Scene {i + 1}</span>
                <select
                  value={s.visual}
                  disabled={locked}
                  onChange={(e) => updateScene(i, { visual: e.target.value as SceneVisual, stat: e.target.value === 'stat' ? s.stat ?? { value: '', label: '' } : undefined })}
                  className="rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent px-2 py-1"
                >
                  {VISUALS.map((v) => <option key={v} value={v} disabled={v === 'chart' && !video.chart}>{v}{v === 'chart' && !video.chart ? ' (no chart data)' : ''}</option>)}
                </select>
                {!locked && (
                  <span className="ml-auto flex gap-1">
                    <button onClick={() => moveScene(i, -1)} className="px-2 rounded border border-slate-300 dark:border-slate-600" aria-label="Move up">↑</button>
                    <button onClick={() => moveScene(i, 1)} className="px-2 rounded border border-slate-300 dark:border-slate-600" aria-label="Move down">↓</button>
                    <button onClick={() => removeScene(i)} className="px-2 rounded border border-red-300 text-red-600" aria-label="Remove scene">✕</button>
                  </span>
                )}
              </div>
              <input className={input} value={s.headline} disabled={locked} onChange={(e) => updateScene(i, { headline: e.target.value })} aria-label="On-screen headline" />
              {s.visual === 'stat' && (
                <div className="grid grid-cols-2 gap-2">
                  <input className={input} placeholder="Figure, as in the article" value={s.stat?.value ?? ''} disabled={locked} onChange={(e) => updateScene(i, { stat: { value: e.target.value, label: s.stat?.label ?? '' } })} />
                  <input className={input} placeholder="Label" value={s.stat?.label ?? ''} disabled={locked} onChange={(e) => updateScene(i, { stat: { value: s.stat?.value ?? '', label: e.target.value } })} />
                </div>
              )}
              <textarea className={input} rows={2} value={s.narration} disabled={locked} onChange={(e) => updateScene(i, { narration: e.target.value })} aria-label="Narration" />
            </li>
          ))}
        </ol>
        <p className="text-xs text-slate-500">A sources slide, with a notice that the voice is synthetic, is added at the end automatically.</p>

        {message && (
          <p role={message.type === 'error' ? 'alert' : 'status'} className={`text-sm ${message.type === 'error' ? 'text-red-600' : 'text-green-600'}`}>{message.text}</p>
        )}

        <div className="flex flex-wrap gap-2">
          {!locked && <button onClick={addScene} className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm">Add scene</button>}
          {!locked && <button onClick={save} disabled={busy || !dirty} className="rounded-lg bg-slate-800 text-white px-4 py-2 text-sm disabled:opacity-50">Save script</button>}
          {!locked && video.status !== 'approved' && (
            <button onClick={render} disabled={busy || dirty || !validation.publishable} title={dirty ? 'Save your changes first' : undefined} className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm disabled:opacity-50">
              {video.files ? 'Render again' : 'Render video'}
            </button>
          )}
          {video.status === 'ready' && <button onClick={() => act('approve')} disabled={busy || dirty} className="rounded-lg bg-green-600 hover:bg-green-700 text-white px-4 py-2 text-sm disabled:opacity-50">Approve</button>}
          {!rendering && video.status !== 'rejected' && <button onClick={() => act('reject')} disabled={busy} className="rounded-lg border border-red-300 text-red-600 px-4 py-2 text-sm">Reject</button>}
          {(video.status === 'approved' || video.status === 'rejected') && <button onClick={() => act('reopen')} disabled={busy} className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm">Reopen</button>}
        </div>
      </div>

      <aside className="space-y-4">
        <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700">
          <h2 className="font-semibold text-sm mb-2">Checks</h2>
          {validation.publishable ? (
            <p className="text-sm text-green-600">All checks pass.</p>
          ) : (
            <ul className="text-sm text-red-600 list-disc pl-4 space-y-1">{validation.errors.map((e) => <li key={e}>{e}</li>)}</ul>
          )}
          {dirty && <p className="mt-2 text-xs text-amber-700">Unsaved edits are not checked until you save.</p>}
        </section>

        <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 space-y-2">
          <h2 className="font-semibold text-sm">Preview</h2>
          {rendering && video.progress && (
            <div className="text-sm">
              <p>{video.progress.step}…</p>
              <progress className="w-full" value={video.progress.done} max={Math.max(1, video.progress.total)} />
            </div>
          )}
          {video.status === 'failed' && <p role="alert" className="text-sm text-red-600">Render failed: {video.error}</p>}
          {hasFiles ? (
            <>
              <video controls className="w-full rounded-lg bg-black" poster={`/api/admin/videos/${video.id}/file/thumbnail.png?v=${stamp}`} src={`/api/admin/videos/${video.id}/file/video.mp4?v=${stamp}`} />
              <p className="text-xs text-slate-500">{video.durationSec}s. Preview is admin-only until distribution is set up.</p>
              <div className="flex gap-3 text-sm">
                <a className="text-blue-600 hover:underline" href={`/api/admin/videos/${video.id}/file/thumbnail.png?v=${stamp}`} target="_blank" rel="noopener noreferrer">Thumbnail</a>
                <a className="text-blue-600 hover:underline" href={`/api/admin/videos/${video.id}/file/captions.srt?v=${stamp}`} target="_blank" rel="noopener noreferrer">Captions (.srt)</a>
              </div>
            </>
          ) : (
            !rendering && video.status !== 'failed' && <p className="text-sm text-slate-500">Not rendered yet.</p>
          )}
        </section>

        <section className="p-4 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700">
          <h2 className="font-semibold text-sm mb-2">Sources (shown at the end)</h2>
          <ol className="text-sm list-decimal pl-4 space-y-1">
            {video.sources.map((s) => (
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
