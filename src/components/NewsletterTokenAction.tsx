'use client'

import { useState } from 'react'

type Props = { action: 'confirm' | 'unsubscribe'; token: string; label: string }

export default function NewsletterTokenAction({ action, token, label }: Props) {
  const [state, setState] = useState<{ kind: 'idle' | 'busy' | 'ok' | 'error'; message?: string }>({ kind: 'idle' })

  async function run() {
    setState({ kind: 'busy' })
    try {
      const res = await fetch('/api/newsletter/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, token }),
      })
      const data = await res.json().catch(() => ({}))
      setState(res.ok ? { kind: 'ok', message: data.message } : { kind: 'error', message: data.error || 'Something went wrong. Please try again.' })
    } catch {
      setState({ kind: 'error', message: 'Network error. Please try again.' })
    }
  }

  if (state.kind === 'ok') return <p className="text-green-700 dark:text-green-400">{state.message}</p>

  return (
    <div className="space-y-3">
      <button
        onClick={run}
        disabled={state.kind === 'busy'}
        className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold px-5 py-2"
      >
        {state.kind === 'busy' ? 'Working…' : label}
      </button>
      {state.kind === 'error' && <p role="alert" className="text-sm text-red-600">{state.message}</p>}
    </div>
  )
}
