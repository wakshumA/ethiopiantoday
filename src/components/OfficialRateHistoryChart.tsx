'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

type Point = { date: string; buying: number; selling: number; rate: number }
type Stats = { first: Point; last: Point; min: Point; max: Point; changePercent: number }
type History = {
  points?: Point[]
  stats?: Stats
  sourceName?: string
  sourceUrl?: string
  observedAt?: string
  partial?: boolean
  error?: string
}

const CODES = ['USD', 'EUR', 'GBP']
const RANGES = [7, 30, 90]

const fetcher = async (url: string): Promise<History> => (await fetch(url)).json()

const shortDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

export default function OfficialRateHistoryChart() {
  const [code, setCode] = useState('USD')
  const [days, setDays] = useState(30)
  const { data, isLoading } = useSWR(`/api/rates/history?code=${code}&days=${days}`, fetcher, {
    revalidateOnFocus: false,
    // Older days are filled in a few at a time, so keep polling until the series is complete.
    refreshInterval: (latest) => (latest?.partial ? 8000 : 0),
  })

  const pill = (active: boolean) =>
    `px-3 py-1 rounded-full text-xs sm:text-sm font-medium border transition-colors ${
      active ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:border-blue-400'
    }`

  const points = data?.points ?? []
  const stats = data?.stats

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {CODES.map((c) => (
          <button key={c} onClick={() => setCode(c)} aria-pressed={code === c} className={pill(code === c)}>
            {c}/ETB
          </button>
        ))}
        <span className="mx-1 text-slate-300">|</span>
        {RANGES.map((r) => (
          <button key={r} onClick={() => setDays(r)} aria-pressed={days === r} className={pill(days === r)}>
            {r} days
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="h-64 rounded-lg bg-gray-200/60 dark:bg-gray-800/50 animate-pulse" />
      ) : points.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-600 dark:text-slate-400">
          {data?.error ?? 'History is unavailable right now.'} We do not show estimated values.
        </p>
      ) : (
        <>
          <div className="h-64 sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} fontSize={11} />
                <YAxis domain={['auto', 'auto']} fontSize={11} width={48} tickFormatter={(v) => Number(v).toFixed(0)} />
                <Tooltip
                  labelFormatter={(l) => shortDate(String(l))}
                  formatter={(value) => Number(value).toFixed(2)}
                />
                <Legend />
                <Line type="monotone" dataKey="buying" name="Buying" stroke="#16a34a" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="selling" name="Selling" stroke="#dc2626" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {stats && (
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Latest ({shortDate(stats.last.date)})</dt>
                <dd className="font-semibold tabular-nums">{stats.last.rate.toFixed(2)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Change since {shortDate(stats.first.date)}</dt>
                <dd className="font-semibold tabular-nums">
                  {stats.changePercent > 0 ? '+' : ''}
                  {stats.changePercent}%
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Low ({shortDate(stats.min.date)})</dt>
                <dd className="font-semibold tabular-nums">{stats.min.rate.toFixed(2)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">High ({shortDate(stats.max.date)})</dt>
                <dd className="font-semibold tabular-nums">{stats.max.rate.toFixed(2)}</dd>
              </div>
            </dl>
          )}

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Source:{' '}
            <a href={data?.sourceUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {data?.sourceName}
            </a>
            , published business days only; latest {data?.observedAt && shortDate(data.observedAt)}. Change and high/low use the
            weighted-average rate; the lines show buying and selling.
            {data?.partial && ' Some dates could not be retrieved, so the series may have extra gaps.'}
          </p>
        </>
      )}
    </div>
  )
}
