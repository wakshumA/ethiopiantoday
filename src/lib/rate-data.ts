import fs from 'fs'
import path from 'path'
import { contentDir } from '@/lib/drafts'

export type RateRow = { code: string; rate: number; buying?: number; selling?: number }

export type RateChange = { previousDate: string; previousRate: number; percent: number }

export type RateSnapshot = {
  kind: 'official' | 'parallel'
  rates: RateRow[]
  sourceName: string
  sourceUrl: string
  // Date or timestamp the source itself reports for these rates; null when nothing could be fetched.
  observedAt: string | null
  fetchedAt: string
  stale: boolean
  changes: Record<string, { daily?: RateChange; weekly?: RateChange }>
  error?: string
}

export const NBE_SOURCE = {
  name: 'National Bank of Ethiopia',
  url: 'https://nbe.gov.et/exchange/indicatives-rates/',
  api: 'https://api.nbe.gov.et/api/filter-exchange-rates',
}

export const PARALLEL_SOURCE = {
  name: 'ethioblackmarket.com (reported parallel-market rates)',
  url: 'https://ethioblackmarket.com',
  api: 'https://ethioblackmarket.com/api/historical-prices',
  latest: 'https://ethioblackmarket.com/api/latest-prices',
}

export const NBE_CODES = ['USD', 'EUR', 'GBP', 'AED', 'SAR', 'KWD', 'CAD', 'CNY', 'JPY', 'CHF']
export const PARALLEL_CODES = ['USD', 'EUR', 'GBP', 'AED', 'SAR', 'KWD', 'CAD']

const STALE_OFFICIAL_DAYS = 5
const STALE_PARALLEL_HOURS = 24

function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}

export function parseNbe(json: any): { date: string | null; rates: RateRow[] } {
  const rows: any[] = Array.isArray(json?.data) ? json.data : []
  const rates: RateRow[] = []
  let date: string | null = null
  for (const r of rows) {
    const code = r?.currency?.code
    if (typeof code !== 'string' || !NBE_CODES.includes(code)) continue
    const buying = num(r.buying)
    const selling = num(r.selling)
    if (!buying || !selling) continue
    const rate = num(r.weighted_average) ?? (buying + selling) / 2
    rates.push({ code, rate, buying, selling })
    if (!date && typeof r.date === 'string') date = r.date
  }
  rates.sort((a, b) => NBE_CODES.indexOf(a.code) - NBE_CODES.indexOf(b.code))
  return { date, rates }
}

export type ParallelPoint = { time: number; value: Record<string, number> }

export function parseParallelPoints(json: any): ParallelPoint[] {
  const normalizeValue = (v: any): Record<string, number> | null => {
    if (!v || typeof v !== 'object') return null
    const obj = (v.value && typeof v.value === 'object' ? v.value : v) as Record<string, unknown>
    const out: Record<string, number> = {}
    for (const [k, raw] of Object.entries(obj)) {
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? parseFloat(raw) : NaN
      if (Number.isFinite(n)) out[k] = n
    }
    return Object.keys(out).length ? out : null
  }

  const normalizeTime = (p: any): number | null => {
    const t = p?.time ?? p?.timestamp ?? p?.date
    if (typeof t === 'number' && Number.isFinite(t)) return t > 1e12 ? Math.floor(t / 1000) : t
    if (typeof t === 'string') {
      const asNum = Number(t)
      if (Number.isFinite(asNum)) return asNum > 1e12 ? Math.floor(asNum / 1000) : asNum
      const ms = Date.parse(t)
      if (!Number.isNaN(ms)) return Math.floor(ms / 1000)
    }
    return null
  }

  const sources = [json?.allLastprice, json?.historicalPrices, json?.range]
  for (const rows of sources) {
    if (!Array.isArray(rows)) continue
    const points = rows
      .map((p) => {
        const time = normalizeTime(p)
        const value = normalizeValue(p)
        return time && value ? { time, value } : null
      })
      .filter((p): p is ParallelPoint => !!p)
      .sort((a, b) => b.time - a.time)

    // The endpoint may return a populated array whose USD values are all null; try the next source.
    if (points.some((point) => num(point.value.USD) !== null)) return points
  }
  return []
}

export type ParallelRange = { min: number; max: number }

export function parseParallelRange(json: any): ParallelRange | null {
  const min = num(json?.range?.min)
  const max = num(json?.range?.max)
  return min && max && max >= min ? { min, max } : null
}

// Hourly averages can include empty slots and read far below the true price (e.g. 128 against 192).
export function filterParallelByRange(points: ParallelPoint[], range: ParallelRange | null, tolerance = 0.08): ParallelPoint[] {
  if (!range) return points
  const low = range.min * (1 - tolerance)
  const high = range.max * (1 + tolerance)
  return points.filter((point) => {
    const usd = num(point.value.USD)
    return usd !== null && usd >= low && usd <= high
  })
}

export function filterParallelOutliers(points: ParallelPoint[], maxDeviation = 0.2): ParallelPoint[] {
  const sorted = [...points]
    .filter((point) => num(point.value.USD) !== null)
    .sort((a, b) => b.time - a.time)

  return sorted.filter((point, index) => {
    const neighbors = sorted
      .filter((_, neighborIndex) => neighborIndex !== index)
      .slice(Math.max(0, index - 2), index + 3)
      .map((neighbor) => num(neighbor.value.USD))
      .filter((value): value is number => value !== null)
      .sort((a, b) => a - b)

    if (neighbors.length < 2) return true
    const middle = Math.floor(neighbors.length / 2)
    const median = neighbors.length % 2 ? neighbors[middle] : (neighbors[middle - 1] + neighbors[middle]) / 2
    return Math.abs(num(point.value.USD)! - median) / median <= maxDeviation
  })
}

export function pctChange(current: number, previous: number): number {
  return Math.round(((current - previous) / previous) * 10000) / 100
}

export function buildChange(current: number, previousDate: string, previousRate: number | undefined): RateChange | undefined {
  if (!previousRate || previousRate <= 0) return undefined
  return { previousDate, previousRate, percent: pctChange(current, previousRate) }
}

export function isOfficialStale(observedDate: string, now = Date.now()): boolean {
  const t = Date.parse(`${observedDate}T00:00:00Z`)
  return Number.isNaN(t) || now - t > STALE_OFFICIAL_DAYS * 24 * 60 * 60 * 1000
}

export function isParallelStale(observedAtMs: number, now = Date.now()): boolean {
  return now - observedAtMs > STALE_PARALLEL_HOURS * 60 * 60 * 1000
}

export function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

export function emptySnapshot(kind: RateSnapshot['kind'], error: string, now = Date.now()): RateSnapshot {
  const src = kind === 'official' ? NBE_SOURCE : PARALLEL_SOURCE
  return {
    kind,
    rates: [],
    sourceName: src.name,
    sourceUrl: src.url,
    observedAt: null,
    fetchedAt: new Date(now).toISOString(),
    stale: true,
    changes: {},
    error,
  }
}

// ---- network layer ----

const CACHE_TTL_MS = 10 * 60 * 1000
const PARALLEL_HISTORY_TTL_MS = 60 * 60 * 1000
const cache: Partial<Record<RateSnapshot['kind'], { ts: number; data: RateSnapshot }>> = {}
export type ParallelHistorySnapshot = {
  points: ParallelPoint[]
  fetchedAt: string
  stale: boolean
  error?: string
}
let parallelHistoryCache: { ts: number; data: ParallelHistorySnapshot } | null = null
let parallelHistoryPending: Promise<ParallelHistorySnapshot> | null = null

class RateLimitedError extends Error {}

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; EthiopianTodayBot/1.0)' },
    signal: AbortSignal.timeout(10000),
  })
  if (res.status === 429) throw new RateLimitedError(`${url} returned 429`)
  if (!res.ok) throw new Error(`${url} returned ${res.status}`)
  return res.json()
}

async function nbeForDate(date: string): Promise<RateRow[] | null> {
  const parsed = parseNbe(await getJson(`${NBE_SOURCE.api}?date=${date}`))
  return parsed.rates.length ? parsed.rates : null
}

// ---- per-day NBE cache ----
// Published days never change, so they are kept (also on disk) and never fetched twice.
// NBE rate-limits bursts, so after a 429 no further requests are made for a minute.

type DayEntry = { ts: number; rates: RateRow[] | null }
let dayStore: Map<string, DayEntry> | null = null
let dayStoreDirty = false
let rateLimitedUntil = 0
const RECENT_DAY_TTL_MS = 15 * 60 * 1000

function dayFile() {
  return path.join(contentDir(), 'rates', 'nbe-days.json')
}

function loadDayStore(): Map<string, DayEntry> {
  if (dayStore) return dayStore
  dayStore = new Map()
  try {
    const raw = JSON.parse(fs.readFileSync(dayFile(), 'utf-8'))
    for (const [date, entry] of Object.entries(raw)) dayStore.set(date, entry as DayEntry)
  } catch {
    // No file yet, or unreadable: start empty.
  }
  return dayStore
}

function persistDayStore() {
  if (!dayStore || !dayStoreDirty) return
  try {
    fs.mkdirSync(path.dirname(dayFile()), { recursive: true })
    const tmp = `${dayFile()}.${process.pid}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(dayStore)))
    fs.renameSync(tmp, dayFile())
    dayStoreDirty = false
  } catch (e) {
    console.error('[Rates] Could not save NBE day cache:', e instanceof Error ? e.message : e)
  }
}

export function resetDayStore() {
  dayStore = null
  dayStoreDirty = false
  rateLimitedUntil = 0
}

export function resetParallelHistoryCache() {
  parallelHistoryCache = null
  parallelHistoryPending = null
}

export function resetRateSnapshotCache() {
  delete cache.official
  delete cache.parallel
}

function peekDay(date: string, now: number): { fresh: boolean; rates: RateRow[] | null | undefined } {
  const hit = loadDayStore().get(date)
  if (!hit) return { fresh: false, rates: undefined }
  const ageDays = (now - Date.parse(`${date}T00:00:00Z`)) / 86400000
  return { fresh: ageDays > 3 || now - hit.ts < RECENT_DAY_TTL_MS, rates: hit.rates }
}

// Returns rates, null (NBE published nothing that day) or undefined (could not be determined).
async function nbeDay(date: string, now: number): Promise<RateRow[] | null | undefined> {
  const peek = peekDay(date, now)
  if (peek.fresh) return peek.rates
  if (Date.now() < rateLimitedUntil) return peek.rates
  try {
    const rates = await nbeForDate(date)
    loadDayStore().set(date, { ts: now, rates })
    dayStoreDirty = true
    return rates
  } catch (e) {
    if (e instanceof RateLimitedError) rateLimitedUntil = Date.now() + 60_000
    // A failed request says nothing about whether NBE published; an older dated copy is still real data.
    return peek.rates
  }
}

// NBE publishes on business days, so walk back from a date until one has data.
async function nbeOnOrBefore(fromMs: number, maxBackDays: number, now: number) {
  try {
    for (let i = 0; i <= maxBackDays; i++) {
      const date = isoDate(fromMs - i * 86400000)
      const rates = await nbeDay(date, now)
      if (rates === undefined) throw new Error('NBE request failed or is rate limited')
      if (rates) return { date, rates }
    }
    return null
  } finally {
    persistDayStore()
  }
}

export async function fetchNbeSnapshot(now = Date.now()): Promise<RateSnapshot> {
  const latest = await nbeOnOrBefore(now, 7, now)
  if (!latest) return emptySnapshot('official', 'No NBE rates published in the last 7 days', now)

  const latestMs = Date.parse(`${latest.date}T00:00:00Z`)
  const [prev, week] = await Promise.all([
    nbeOnOrBefore(latestMs - 86400000, 4, now).catch(() => null),
    nbeOnOrBefore(latestMs - 7 * 86400000, 3, now).catch(() => null),
  ])

  const changes: RateSnapshot['changes'] = {}
  for (const r of latest.rates) {
    const daily = prev ? buildChange(r.rate, prev.date, prev.rates.find((p) => p.code === r.code)?.rate) : undefined
    const weekly = week ? buildChange(r.rate, week.date, week.rates.find((p) => p.code === r.code)?.rate) : undefined
    if (daily || weekly) changes[r.code] = { daily, weekly }
  }

  return {
    kind: 'official',
    rates: latest.rates,
    sourceName: NBE_SOURCE.name,
    sourceUrl: NBE_SOURCE.url,
    observedAt: latest.date,
    fetchedAt: new Date(now).toISOString(),
    stale: isOfficialStale(latest.date, now),
    changes,
  }
}

export async function fetchParallelSnapshot(now = Date.now()): Promise<RateSnapshot> {
  const history = await getParallelHistory(now)
  const points = history.points

  const latest = points[0]
  if (!latest) return emptySnapshot('parallel', 'No parallel-market data returned', now)

  const rates: RateRow[] = []
  for (const code of PARALLEL_CODES) {
    const v = num(latest.value[code])
    if (v) rates.push({ code, rate: Math.round(v * 100) / 100 })
  }

  // Compare with the reading closest to 24 hours earlier, if the feed reaches back that far.
  const target = latest.time - 24 * 3600
  const earlier = points.filter((p) => p.time <= target + 3 * 3600).sort((a, b) => Math.abs(a.time - target) - Math.abs(b.time - target))[0]
  const changes: RateSnapshot['changes'] = {}
  if (earlier && Math.abs(earlier.time - target) <= 3 * 3600) {
    for (const r of rates) {
      const daily = buildChange(r.rate, new Date(earlier.time * 1000).toISOString(), num(earlier.value[r.code]) ?? undefined)
      if (daily) changes[r.code] = { daily }
    }
  }

  const observedMs = latest.time * 1000
  return {
    kind: 'parallel',
    rates,
    sourceName: PARALLEL_SOURCE.name,
    sourceUrl: PARALLEL_SOURCE.url,
    observedAt: new Date(observedMs).toISOString(),
    fetchedAt: history.fetchedAt,
    stale: history.stale || isParallelStale(observedMs, now),
    changes,
    ...(history.error ? { error: history.error } : {}),
  }
}

export async function getParallelHistory(now = Date.now()): Promise<ParallelHistorySnapshot> {
  if (parallelHistoryCache && now - parallelHistoryCache.ts < PARALLEL_HISTORY_TTL_MS) {
    return parallelHistoryCache.data
  }
  if (parallelHistoryPending) return parallelHistoryPending

  parallelHistoryPending = (async () => {
    try {
      const nowSec = Math.floor(now / 1000)
      let range: ParallelRange | null = null
      let points: ParallelPoint[] = []

      // Raw readings with the source's own day range; hourly averages are only the fallback.
      try {
        const latest = await getJson(PARALLEL_SOURCE.latest)
        range = parseParallelRange(latest)
        points = filterParallelOutliers(filterParallelByRange(parseParallelPoints(latest), range))
      } catch {
        // Fall back to the hourly history below.
      }

      if (points.length === 0) {
        const windows = [0, 6, 12, 18, 24, 30, 36]
        const merged = new Map<number, ParallelPoint>()
        for (const h of windows) {
          try {
            const hourly = parseParallelPoints(
              await getJson(`${PARALLEL_SOURCE.api}?before=${nowSec - h * 3600}&period=hourly`)
            )
            for (const point of hourly) if (!merged.has(point.time)) merged.set(point.time, point)
          } catch {
            // Keep trying older windows.
          }
        }
        points = filterParallelOutliers(filterParallelByRange(Array.from(merged.values()), range))
      }
      // The feed can publish only zeros or nulls for days; walk back to its latest real reading.
      for (let h = 42; h <= 168 && points.length === 0; h += 6) {
        try {
          points = filterParallelOutliers(
            filterParallelByRange(
              parseParallelPoints(await getJson(`${PARALLEL_SOURCE.api}?before=${nowSec - h * 3600}&period=hourly`)),
              range
            )
          )
        } catch {
          // Keep trying older windows.
        }
      }
      if (points.length === 0) {
        try {
          const fallback = parseParallelPoints(await getJson(`${PARALLEL_SOURCE.api}?before=${nowSec}&count=300`))
          points = filterParallelOutliers(filterParallelByRange(fallback, range))
        } catch (e) {
          if (!range) throw e
        }
      }

      // Last resort: the high of the day range the source itself reports, clearly flagged.
      const usedRangeHigh = points.length === 0 && range !== null
      if (usedRangeHigh) points = [{ time: nowSec, value: { USD: range!.max } }]
      if (points.length === 0) throw new Error('No usable parallel history returned')

      const data: ParallelHistorySnapshot = {
        points,
        fetchedAt: new Date(now).toISOString(),
        stale: usedRangeHigh,
        ...(usedRangeHigh ? { error: "The source reported no current USD price; showing the high of its reported day range" } : {}),
      }
      parallelHistoryCache = { ts: now, data }
      return data
    } catch (e) {
      if (!parallelHistoryCache?.data.points.length) throw e
      const data: ParallelHistorySnapshot = {
        ...parallelHistoryCache.data,
        stale: true,
        error: 'Live refresh failed; showing the last successful parallel rates',
      }
      parallelHistoryCache = { ts: now, data }
      return data
    }
  })()

  try {
    return await parallelHistoryPending
  } finally {
    parallelHistoryPending = null
  }
}

async function cached(kind: RateSnapshot['kind'], fetcher: () => Promise<RateSnapshot>, force: boolean): Promise<RateSnapshot> {
  const hit = cache[kind]
  if (!force && hit && Date.now() - hit.ts < CACHE_TTL_MS) return hit.data
  try {
    const data = await fetcher()
    if (data.rates.length > 0) cache[kind] = { ts: Date.now(), data }
    else if (hit) return { ...hit.data, stale: true, error: 'Live refresh returned no rates; showing the last successful reading' }
    return data
  } catch (e) {
    console.error(`[Rates] ${kind} fetch failed:`, e instanceof Error ? e.message : e)
    // The last good reading is returned but flagged stale, never replaced by invented numbers.
    if (hit) return { ...hit.data, stale: true, error: 'Live refresh failed; showing the last successful reading' }
    return emptySnapshot(kind, 'Source unavailable')
  }
}

export const getOfficialSnapshot = (force = false) => cached('official', () => fetchNbeSnapshot(), force)
export const getParallelSnapshot = (force = false) => cached('parallel', () => fetchParallelSnapshot(), force)

// ---- NBE history ----

export type SeriesPoint = { date: string; buying: number; selling: number; rate: number }

export type SeriesStats = {
  first: SeriesPoint
  last: SeriesPoint
  min: SeriesPoint
  max: SeriesPoint
  changePercent: number
}

export const SERIES_RANGES = [7, 30, 90] as const

export function buildSeriesStats(points: SeriesPoint[]): SeriesStats | null {
  if (points.length === 0) return null
  const first = points[0]
  const last = points[points.length - 1]
  const min = points.reduce((a, b) => (b.rate < a.rate ? b : a))
  const max = points.reduce((a, b) => (b.rate > a.rate ? b : a))
  return { first, last, min, max, changePercent: pctChange(last.rate, first.rate) }
}

// A single request makes at most this many new NBE calls; the rest fill in on later requests.
const MAX_LIVE_FETCHES_PER_REQUEST = 12

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i])
      }
    })
  )
  return out
}

export async function getNbeSeries(code: string, days: number, now = Date.now()): Promise<{ points: SeriesPoint[]; failedDays: number }> {
  const dates = Array.from({ length: days + 1 }, (_, i) => isoDate(now - (days - i) * 86400000))

  // Newest dates are fetched first so the most useful part of the chart fills in earliest.
  const toFetch = [...dates].reverse().filter((d) => !peekDay(d, now).fresh).slice(0, MAX_LIVE_FETCHES_PER_REQUEST)
  await mapLimit(toFetch, 2, (d) => nbeDay(d, now))
  persistDayStore()

  const points: SeriesPoint[] = []
  let failedDays = 0
  for (const date of dates) {
    const { rates } = peekDay(date, now)
    if (rates === undefined) {
      failedDays++
      continue
    }
    const row = rates?.find((r) => r.code === code)
    if (row?.buying && row.selling) points.push({ date, buying: row.buying, selling: row.selling, rate: row.rate })
  }
  return { points, failedDays }
}
