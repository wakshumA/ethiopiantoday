'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'

type HeroRate = { buying: number | null; selling: number | null }
type HeroRates = { usd: HeroRate; eur: HeroRate; gbp: HeroRate }
type HeroSnapshot = {
  rates: HeroRates
  asOf: string | null
  sourceName: string
  stale: boolean
  changes: Record<string, number | undefined>
  cachedAt: number
}

const CACHE_KEY = 'ethiopiantoday-official-rates-v1'
const CACHE_MAX_AGE = 2 * 60 * 60 * 1000

const emptyRates: HeroRates = {
  usd: { buying: null, selling: null },
  eur: { buying: null, selling: null },
  gbp: { buying: null, selling: null },
}

function isValidRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function parseSnapshot(data: unknown): HeroSnapshot | null {
  if (!data || typeof data !== 'object') return null
  const payload = data as Record<string, unknown>
  if (!Array.isArray(payload.rates)) return null

  const rows = payload.rates as Array<Record<string, unknown>>
  const rateFor = (code: string): HeroRate => {
    const row = rows.find((rate) => rate.code === code)
    return {
      buying: isValidRate(row?.buying) ? row.buying : null,
      selling: isValidRate(row?.selling) ? row.selling : null,
    }
  }
  const rates: HeroRates = {
    usd: rateFor('USD'),
    eur: rateFor('EUR'),
    gbp: rateFor('GBP'),
  }

  if (!Object.values(rates).some((rate) => rate.buying !== null || rate.selling !== null)) return null

  const rawChanges = payload.changes && typeof payload.changes === 'object'
    ? payload.changes as Record<string, unknown>
    : {}
  const changeFor = (code: string): number | undefined => {
    const daily = rawChanges[code] && typeof rawChanges[code] === 'object'
      ? (rawChanges[code] as Record<string, unknown>).daily
      : null
    const percent = daily && typeof daily === 'object'
      ? (daily as Record<string, unknown>).percent
      : null
    return typeof percent === 'number' && Number.isFinite(percent) ? percent : undefined
  }

  return {
    rates,
    asOf: typeof payload.observedAt === 'string' ? payload.observedAt : null,
    sourceName: typeof payload.sourceName === 'string' && payload.sourceName ? payload.sourceName : 'Official source',
    stale: Boolean(payload.stale),
    changes: {
      USD: changeFor('USD'),
      EUR: changeFor('EUR'),
      GBP: changeFor('GBP'),
    },
    cachedAt: Date.now(),
  }
}

function parseCachedSnapshot(raw: string | null): HeroSnapshot | null {
  try {
    if (!raw) return null

    const cached = JSON.parse(raw) as HeroSnapshot
    if (!cached || typeof cached !== 'object' || !Number.isFinite(cached.cachedAt)) return null
    const parsed = parseSnapshot({
      observedAt: cached.asOf,
      sourceName: cached.sourceName,
      stale: cached.stale,
      changes: Object.fromEntries(Object.entries(cached.changes ?? {}).map(([code, percent]) => [code, { daily: { percent } }])),
      rates: Object.entries(cached.rates ?? {}).flatMap(([code, rate]) => {
        const currencyCode = code.toUpperCase()
        return currencyCode === 'USD' || currencyCode === 'EUR' || currencyCode === 'GBP'
          ? [{ code: currencyCode, buying: rate?.buying, selling: rate?.selling }]
          : []
      }),
    })

    return parsed ? { ...parsed, cachedAt: cached.cachedAt, stale: true } : null
  } catch {
    return null
  }
}

function subscribeToCache(onChange: () => void) {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener('storage', onChange)
  return () => window.removeEventListener('storage', onChange)
}

function getCacheSnapshot() {
  try {
    return localStorage.getItem(CACHE_KEY)
  } catch {
    return null
  }
}

function getServerCacheSnapshot() {
  return null
}

export default function HeroSection() {
  const cachedRaw = useSyncExternalStore(subscribeToCache, getCacheSnapshot, getServerCacheSnapshot)
  const cachedSnapshot = parseCachedSnapshot(cachedRaw)
  const [snapshot, setSnapshot] = useState<HeroSnapshot | null>(null)
  const visibleSnapshot = cachedSnapshot && (!snapshot || cachedSnapshot.cachedAt > snapshot.cachedAt)
    ? cachedSnapshot
    : snapshot
  const rates = visibleSnapshot?.rates ?? emptyRates
  const asOf = visibleSnapshot?.asOf ?? null
  const sourceName = visibleSnapshot?.sourceName ?? 'Official source'
  const stale = visibleSnapshot?.stale ?? false
  const changes = visibleSnapshot?.changes ?? {}

  useEffect(() => {
    const cached = parseCachedSnapshot(cachedRaw)
    let active = true
    let refreshTimeout: ReturnType<typeof setTimeout>

    const fetchRates = async () => {
      try {
        const response = await fetch('/api/rates/official', { cache: 'no-store' })
        const data = await response.json()

        const snapshot = response.ok ? parseSnapshot(data) : null
        if (!snapshot || !active) return

        setSnapshot(snapshot)
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot))
        } catch {}
      } catch (error) {
        console.error('Error fetching official rates:', error)
      }
    }

    const scheduleRefresh = (delay: number) => {
      refreshTimeout = setTimeout(async () => {
        await fetchRates()
        if (active) scheduleRefresh(CACHE_MAX_AGE)
      }, delay)
    }

    const cacheAge = cached ? Math.max(0, Date.now() - cached.cachedAt) : CACHE_MAX_AGE
    scheduleRefresh(cacheAge < CACHE_MAX_AGE ? CACHE_MAX_AGE - cacheAge : 0)

    return () => {
      active = false
      clearTimeout(refreshTimeout)
    }
  }, [cachedRaw])

  return (
    <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-blue-600 via-blue-500 to-purple-600 dark:from-blue-900 dark:via-blue-800 dark:to-purple-900 p-2 sm:p-2.5 shadow-lg">
      {/* Decorative Elements */}
      <div className="absolute top-0 right-0 w-12 h-12 bg-white/10 rounded-full blur-xl -translate-y-1/2 translate-x-1/2"></div>
      <div className="absolute bottom-0 left-0 w-8 h-8 bg-purple-500/20 rounded-full blur-lg translate-y-1/2 -translate-x-1/2"></div>
      
      {/* Animated Background Gradient */}
      <div className="absolute inset-0 opacity-30">
        <div className="absolute top-1/4 left-1/4 w-6 h-6 bg-yellow-400 rounded-full mix-blend-multiply filter blur-lg animate-blob"></div>
        <div className="absolute top-1/3 right-1/4 w-6 h-6 bg-pink-400 rounded-full mix-blend-multiply filter blur-lg animate-blob animation-delay-2000"></div>
        <div className="absolute bottom-1/4 left-1/3 w-6 h-6 bg-blue-400 rounded-full mix-blend-multiply filter blur-lg animate-blob animation-delay-4000"></div>
      </div>
      
      <div className="relative z-10">
        <div className="flex items-center gap-1 mb-1.5">
          <h1 className="text-xs sm:text-sm md:text-base font-bold text-white drop-shadow truncate">
            Ethiopian Birr Exchange Rates (Official)
          </h1>
        </div>
        <p className="text-blue-100 text-xs mb-2 max-w-2xl line-clamp-1">
          {sourceName} rates{asOf ? ` as of ${new Date(`${asOf.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })}` : ''}
        </p>
        {stale && (
          <p className="text-xs text-amber-100 mb-2">
            Showing the last available official rates; these may be out of date.
          </p>
        )}
        
        {/* Quick Stats */}
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          <div className="group bg-white/10 backdrop-blur-md rounded-lg p-2 border border-white/20 hover:bg-white/15 transition-all duration-300 hover:scale-105 cursor-pointer relative">
            <div className="absolute -top-1 -right-1 w-2 h-2 bg-green-400 rounded-full animate-ping-slow opacity-75"></div>
            <div className="text-white/80 text-xs mb-0.5 font-medium">USD</div>
            <div className="text-white text-xs sm:text-sm font-bold">
              {rates.usd.buying === null || rates.usd.selling === null ? '—' : `${rates.usd.buying.toFixed(4)} / ${rates.usd.selling.toFixed(4)}`}
            </div>
            <div className="text-xs text-white/70">Buy / Sell{changes.USD !== undefined && ` · ${changes.USD > 0 ? '+' : ''}${changes.USD}%`}</div>
          </div>
          <div className="group bg-white/10 backdrop-blur-md rounded-lg p-2 border border-white/20 hover:bg-white/15 transition-all duration-300 hover:scale-105 cursor-pointer relative">
            <div className="absolute -top-1 -right-1 w-2 h-2 bg-blue-400 rounded-full animate-ping-slow opacity-75" style={{ animationDelay: '0.4s' }}></div>
            <div className="text-white/80 text-xs mb-0.5 font-medium">EUR</div>
            <div className="text-white text-xs sm:text-sm font-bold">
              {rates.eur.buying === null || rates.eur.selling === null ? '—' : `${rates.eur.buying.toFixed(4)} / ${rates.eur.selling.toFixed(4)}`}
            </div>
            <div className="text-xs text-white/70">Buy / Sell{changes.EUR !== undefined && ` · ${changes.EUR > 0 ? '+' : ''}${changes.EUR}%`}</div>
          </div>
          <div className="group bg-white/10 backdrop-blur-md rounded-lg p-2 border border-white/20 hover:bg-white/15 transition-all duration-300 hover:scale-105 cursor-pointer relative">
            <div className="absolute -top-1 -right-1 w-2 h-2 bg-cyan-400 rounded-full animate-ping-slow opacity-75" style={{ animationDelay: '0.8s' }}></div>
            <div className="text-white/80 text-xs mb-0.5 font-medium">GBP</div>
            <div className="text-white text-xs sm:text-sm font-bold">
              {rates.gbp.buying === null || rates.gbp.selling === null ? '—' : `${rates.gbp.buying.toFixed(4)} / ${rates.gbp.selling.toFixed(4)}`}
            </div>
            <div className="text-xs text-white/70">Buy / Sell{changes.GBP !== undefined && ` · ${changes.GBP > 0 ? '+' : ''}${changes.GBP}%`}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
