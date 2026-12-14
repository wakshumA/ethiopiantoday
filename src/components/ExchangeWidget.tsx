"use client"
import useSWR from 'swr'
import clsx from 'clsx'

type Change = { previousDate: string; percent: number }
type Row = { code: string; rate: number; buying?: number; selling?: number }
type Snapshot = {
  rates?: Row[]
  sourceName?: string
  sourceUrl?: string
  observedAt?: string | null
  stale?: boolean
  error?: string
  changes?: Record<string, { daily?: Change; weekly?: Change }>
}

const fetcher = async (url: string): Promise<Snapshot> => {
  const res = await fetch(url)
  return res.json()
}

const fmt = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n)

function formatObserved(observedAt: string | null | undefined): string {
  if (!observedAt) return 'date unavailable'
  if (observedAt.length <= 10) {
    return new Date(`${observedAt}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
  }
  return new Date(observedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })
}

function ChangeBadge({ change }: { change?: Change }) {
  if (!change) return null
  const up = change.percent > 0
  const flat = change.percent === 0
  return (
    <span
      title={`Compared with ${change.previousDate.slice(0, 10)}`}
      className={clsx('ml-1 text-[10px] tabular-nums', flat ? 'text-gray-500' : up ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400')}
    >
      {flat ? '0%' : `${up ? '+' : ''}${change.percent}%`}
    </span>
  )
}

function Provenance({ data }: { data?: Snapshot }) {
  if (!data) return null
  return (
    <div className="mt-3 space-y-1 text-xs text-gray-500 dark:text-gray-400">
      <p>
        As of {formatObserved(data.observedAt)} · Source:{' '}
        {data.sourceUrl ? (
          <a href={data.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
            {data.sourceName}
          </a>
        ) : (
          data.sourceName
        )}
      </p>
      {data.stale && data.rates && data.rates.length > 0 && (
        <p className="text-amber-700 dark:text-amber-400">These rates may be out of date.</p>
      )}
    </div>
  )
}

function Unavailable({ data }: { data?: Snapshot }) {
  return (
    <div className="p-3 rounded-lg bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800">
      <p className="text-xs text-yellow-800 dark:text-yellow-200">
        {data?.error ?? 'Rates are temporarily unavailable.'} We do not show estimated rates.
      </p>
    </div>
  )
}

export default function ExchangeWidget() {
  // Upstream sources update at most every few minutes, so a 5-minute refresh is enough.
  const { data: official, isLoading: loadingOfficial } = useSWR('/api/rates/official', fetcher, { refreshInterval: 300_000 })
  const { data: parallel, isLoading: loadingParallel } = useSWR('/api/rates/parallel', fetcher, { refreshInterval: 3_600_000 })

  const skeleton = (
    <div className="space-y-2 animate-pulse">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="h-6 bg-gray-200/70 dark:bg-gray-700/50 rounded" />
      ))}
    </div>
  )

  return (
    <div className="rounded-2xl overflow-hidden shadow-[0_4px_20px_rgba(0,0,0,0.06)] hover:shadow-[0_16px_40px_rgba(0,0,0,0.10)] ring-1 ring-amber-200/30 dark:ring-slate-700/50 bg-gradient-to-br from-white via-amber-50/50 to-orange-50/50 dark:from-slate-800 dark:via-slate-700/70 dark:to-slate-700/50 transition-all duration-500">
      <div className="px-4 sm:px-6 py-3 sm:py-4 bg-gradient-to-br from-blue-500 to-blue-600 text-white dark:from-blue-600 dark:to-blue-700">
        <h3 className="text-base sm:text-lg md:text-xl font-semibold tracking-tight">Exchange Rates (ETB)</h3>
      </div>

      <div className="p-3 sm:p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {/* Official */}
          <div>
            <h4 className="mb-2 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <span className="inline-flex w-2 h-2 bg-blue-500 rounded-full" />
              <span>Official Rates (CBE/NBE fallback)</span>
            </h4>
            {loadingOfficial ? (
              skeleton
            ) : !official?.rates?.length ? (
              <Unavailable data={official} />
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2 pb-2 border-b border-gray-200 dark:border-gray-800">
                  <div />
                  <div className="text-xs font-medium text-green-700 dark:text-green-400 text-center">Buy</div>
                  <div className="text-xs font-medium text-red-700 dark:text-red-400 text-center">Sell</div>
                </div>
                <ul className="divide-y divide-gray-200 dark:divide-gray-800">
                  {official.rates.map((r) => (
                    <li key={r.code} className="grid grid-cols-3 gap-2 items-center py-2 px-1 sm:px-2">
                      <span className={clsx('text-xs sm:text-sm text-slate-900 dark:text-slate-100', r.code === 'USD' && 'font-semibold')}>
                        {r.code}
                        <ChangeBadge change={official.changes?.[r.code]?.daily} />
                      </span>
                      <span className="px-2 py-1 rounded bg-green-50 dark:bg-green-900/20 text-center text-xs font-medium tabular-nums text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800">
                        {r.buying ? fmt(r.buying) : '—'}
                      </span>
                      <span className="px-2 py-1 rounded bg-red-50 dark:bg-red-900/20 text-center text-xs font-medium tabular-nums text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800">
                        {r.selling ? fmt(r.selling) : '—'}
                      </span>
                    </li>
                  ))}
                </ul>
                <Provenance data={official} />
              </>
            )}
          </div>

          {/* Parallel */}
          <div>
            <h4 className="mb-2 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <span className="inline-flex w-2 h-2 bg-purple-500 rounded-full" />
              <span>Parallel Market (reported)</span>
            </h4>
            {loadingParallel ? (
              skeleton
            ) : !parallel?.rates?.length ? (
              <Unavailable data={parallel} />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 pb-2 border-b border-gray-200 dark:border-gray-800">
                  <div />
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-300 text-center">Rate</div>
                </div>
                <ul className="divide-y divide-gray-200 dark:divide-gray-800">
                  {parallel.rates.map((r) => (
                    <li key={r.code} className="grid grid-cols-2 gap-2 items-center py-2 px-1 sm:px-2">
                      <span className={clsx('text-xs sm:text-sm text-slate-900 dark:text-slate-100', r.code === 'USD' && 'font-semibold')}>
                        {r.code}
                        <ChangeBadge change={parallel.changes?.[r.code]?.daily} />
                      </span>
                      <span className="text-xs sm:text-sm tabular-nums text-slate-700 dark:text-slate-300 text-center">{fmt(r.rate)}</span>
                    </li>
                  ))}
                </ul>
                <Provenance data={parallel} />
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Informal-market rates are reported by a third party and are not official or verified.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
