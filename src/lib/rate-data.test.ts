import fs from 'fs'
import os from 'os'
import path from 'path'
import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest'
import {
  buildChange,
  buildSeriesStats,
  filterParallelOutliers,
  fetchNbeSnapshot,
  fetchParallelSnapshot,
  getParallelHistory,
  getOfficialSnapshot,
  getNbeSeries,
  resetDayStore,
  resetRateSnapshotCache,
  isOfficialStale,
  isParallelStale,
  parseNbe,
  parseParallelPoints,
  pctChange,
  resetParallelHistoryCache,
} from './rate-data'

const nbeRow = (code: string, buying: string, selling: string, date: string, wa?: string) => ({
  buying,
  selling,
  weighted_average: wa,
  date,
  currency: { code },
})

let tmpDir: string
beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rates-'))
  process.env.CONTENT_DIR = tmpDir
  resetDayStore()
  resetParallelHistoryCache()
  resetRateSnapshotCache()
})
afterEach(() => {
  vi.unstubAllGlobals()
  resetDayStore()
  resetParallelHistoryCache()
  resetRateSnapshotCache()
  fs.rmSync(tmpDir, { recursive: true, force: true })
  delete process.env.CONTENT_DIR
})

describe('parseNbe', () => {
  it('reads wanted currencies with the source date', () => {
    const out = parseNbe({
      data: [nbeRow('USD', '161.4915', '163.1064', '2026-12-11', '162.2989'), nbeRow('XXX', '1', '2', '2026-12-11')],
    })
    expect(out.date).toBe('2026-12-11')
    expect(out.rates).toEqual([{ code: 'USD', rate: 162.2989, buying: 161.4915, selling: 163.1064 }])
  })

  it('averages buying and selling when no weighted average, and skips bad rows', () => {
    const out = parseNbe({ data: [nbeRow('EUR', '100', '110', '2026-12-11'), nbeRow('GBP', 'abc', '2', '2026-12-11')] })
    expect(out.rates).toEqual([{ code: 'EUR', rate: 105, buying: 100, selling: 110 }])
  })

  it('returns nothing for an empty or malformed response', () => {
    expect(parseNbe({ data: [] }).rates).toEqual([])
    expect(parseNbe(null).rates).toEqual([])
  })
})

describe('parseParallelPoints', () => {
  it('sorts newest first and drops malformed points', () => {
    const pts = parseParallelPoints({ historicalPrices: [{ time: 1, value: { USD: 1 } }, { time: 3, value: { USD: 3 } }, { time: 'x' }] })
    expect(pts.map((p) => p.time)).toEqual([3, 1])
  })

  it('accepts allLastprice and falls back to range', () => {
    const fromAll = parseParallelPoints({ allLastprice: [{ time: 10, value: { USD: '191.2' } }, { time: 9, value: { USD: 190.1 } }] })
    expect(fromAll.map((p) => p.time)).toEqual([10, 9])
    expect(fromAll[0].value.USD).toBe(191.2)

    const fromRange = parseParallelPoints({ range: [{ timestamp: '1703019600', value: { USD: 113.04 } }, { timestamp: 1703016000, value: { USD: 113.0 } }] })
    expect(fromRange.map((p) => p.time)).toEqual([1703019600, 1703016000])
  })

  it('falls through null-only allLastprice to valid historicalPrices', () => {
    const pts = parseParallelPoints({
      allLastprice: [{ time: 1765494000, value: { USD: null, EUR: null, GBP: null } }],
      historicalPrices: [{ time: 1765497600, value: { USD: 181.47992594225195, EUR: 212.98648292495503, GBP: 242.74971194869124 } }],
    })
    expect(pts).toEqual([{
      time: 1765497600,
      value: { USD: 181.47992594225195, EUR: 212.98648292495503, GBP: 242.74971194869124 },
    }])
  })

  it('removes an isolated wrong USD point without dropping nearby rates', () => {
    const points = [
      { time: 4, value: { USD: 194 } },
      { time: 3, value: { USD: 193 } },
      { time: 2, value: { USD: 128.159 } },
      { time: 1, value: { USD: 192 } },
    ]
    expect(filterParallelOutliers(points).map((point) => point.time)).toEqual([4, 3, 1])
  })
})

describe('change helpers', () => {
  it('computes percent change to two decimals', () => {
    expect(pctChange(110, 100)).toBe(10)
    expect(pctChange(161.4915, 160)).toBe(0.93)
  })

  it('does not invent a change without a previous value', () => {
    expect(buildChange(100, '2026-12-10', undefined)).toBeUndefined()
  })

  it('flags stale readings', () => {
    const now = Date.parse('2026-12-13T00:00:00Z')
    expect(isOfficialStale('2026-12-11', now)).toBe(false)
    expect(isOfficialStale('2026-12-01', now)).toBe(true)
    expect(isParallelStale(now - 2 * 3600e3, now)).toBe(false)
    expect(isParallelStale(now - 30 * 3600e3, now)).toBe(true)
  })
})

describe('series', () => {
  afterEach(() => vi.unstubAllGlobals())

  const p = (date: string, rate: number) => ({ date, buying: rate - 1, selling: rate + 1, rate })

  it('summarises a series without inventing values', () => {
    const s = buildSeriesStats([p('2026-12-01', 100), p('2026-12-02', 90), p('2026-12-03', 110)])!
    expect(s.min.date).toBe('2026-12-02')
    expect(s.max.date).toBe('2026-12-03')
    expect(s.changePercent).toBe(10)
    expect(buildSeriesStats([])).toBeNull()
  })

  it('collects published days, skips empty ones and counts failed requests', async () => {
    const now = Date.parse('2026-12-13T10:00:00Z')
    vi.stubGlobal('fetch', async (url: string) => {
      const date = new URL(url).searchParams.get('date')!
      if (date === '2026-12-10') throw new Error('network')
      if (date === '2026-12-09' || date === '2026-12-11') {
        return { ok: true, status: 200, json: async () => ({ data: [nbeRow('USD', '160', '164', date, '162')] }) }
      }
      return { ok: true, status: 200, json: async () => ({ data: [] }) }
    })
    const { points, failedDays } = await getNbeSeries('USD', 5, now)
    expect(points.map((x) => x.date)).toEqual(['2026-12-09', '2026-12-11'])
    expect(failedDays).toBe(1)
  })
  it('keeps published days on disk and does not refetch them after a restart', async () => {
    const now = Date.parse('2026-12-13T10:00:00Z')
    const ok = async (url: string) => {
      const date = new URL(url).searchParams.get('date')!
      return { ok: true, status: 200, json: async () => ({ data: date === '2026-12-09' ? [nbeRow('USD', '160', '164', date, '162')] : [] }) }
    }
    vi.stubGlobal('fetch', ok)
    await getNbeSeries('USD', 5, now)

    resetDayStore()
    const spy = vi.fn(ok)
    vi.stubGlobal('fetch', spy)
    const { points, failedDays } = await getNbeSeries('USD', 5, now)
    expect(points.map((x) => x.date)).toEqual(['2026-12-09'])
    expect(failedDays).toBe(0)
    // Only dates newer than 3 days may be refetched; the older ones came from disk.
    expect(spy.mock.calls.every(([u]) => ['2026-12-11', '2026-12-12', '2026-12-13'].includes(new URL(u as string).searchParams.get('date')!))).toBe(true)
  })

  it('limits live calls per request', async () => {
    const now = Date.parse('2026-12-13T10:00:00Z')
    const spy = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: [] }) }))
    vi.stubGlobal('fetch', spy)
    const { failedDays } = await getNbeSeries('USD', 90, now)
    expect(spy.mock.calls.length).toBeLessThanOrEqual(12)
    expect(failedDays).toBeGreaterThan(0)
  })

  it('stops calling NBE after a 429', async () => {
    const now = Date.parse('2026-12-13T10:00:00Z')
    const spy = vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) }))
    vi.stubGlobal('fetch', spy)
    await getNbeSeries('USD', 30, now)
    expect(spy.mock.calls.length).toBeLessThanOrEqual(2)
    await getNbeSeries('USD', 30, now)
    expect(spy.mock.calls.length).toBeLessThanOrEqual(2)
  })
})

describe('snapshots', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('uses the last official snapshot when a refresh returns no rates', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const date = new URL(url).searchParams.get('date')!
      return { ok: true, status: 200, json: async () => ({ data: [nbeRow('USD', '160', '164', date, '162')] }) }
    })
    const first = await getOfficialSnapshot(true)
    expect(first.rates).toHaveLength(1)

    resetDayStore()
    fs.rmSync(path.join(tmpDir, 'rates', 'nbe-days.json'), { force: true })
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ data: [] }) }))
    const fallback = await getOfficialSnapshot(true)
    expect(fallback.rates).toEqual(first.rates)
    expect(fallback.observedAt).toBe(first.observedAt)
    expect(fallback.stale).toBe(true)
    expect(fallback.error).toContain('last successful')
  })

  it('reuses parallel history for one hour', async () => {
    const now = Date.parse('2026-12-13T10:00:00Z')
    const time = Math.floor(now / 1000) - 600
    const spy = vi.fn(async (_url: string) => ({
      ok: true,
      status: 200,
      json: async () => ({ historicalPrices: [{ time, value: { USD: 193.5 } }] }),
    }))
    vi.stubGlobal('fetch', spy)

    await getParallelHistory(now)
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy.mock.calls.map((c) => String(c[0]))).toContain('https://ethioblackmarket.com/api/latest-prices?period=daily')
    await getParallelHistory(now + 59 * 60 * 1000)
    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('serves last successful parallel history as stale when refresh fails', async () => {
    const now = Date.parse('2026-12-13T10:00:00Z')
    const time = Math.floor(now / 1000) - 600
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      json: async () => ({ historicalPrices: [{ time, value: { USD: 193.5 } }] }),
    }))
    const first = await getParallelHistory(now)
    expect(first.stale).toBe(false)

    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('upstream unavailable') }))
    const fallback = await getParallelHistory(now + 61 * 60 * 1000)
    expect(fallback.points).toEqual(first.points)
    expect(fallback.fetchedAt).toBe(first.fetchedAt)
    expect(fallback.stale).toBe(true)
    expect(fallback.error).toContain('Live refresh failed')
  })

  it('walks back over weekend dates and attaches source date and changes', async () => {
    const now = Date.parse('2026-12-13T10:00:00Z') // Sunday
    const byDate: Record<string, any> = {
      '2026-12-11': { data: [nbeRow('USD', '160', '164', '2026-12-11', '162')] },
      '2026-12-10': { data: [nbeRow('USD', '158', '162', '2026-12-10', '160')] },
      '2026-12-04': { data: [nbeRow('USD', '150', '154', '2026-12-04', '152')] },
    }
    vi.stubGlobal('fetch', async (url: string) => {
      const date = new URL(url).searchParams.get('date')!
      return { ok: true, status: 200, json: async () => byDate[date] ?? { data: [] } }
    })
    const snap = await fetchNbeSnapshot(now)
    expect(snap.observedAt).toBe('2026-12-11')
    expect(snap.stale).toBe(false)
    expect(snap.changes.USD.daily).toMatchObject({ previousDate: '2026-12-10', percent: 1.25 })
    expect(snap.changes.USD.weekly).toMatchObject({ previousDate: '2026-12-04' })
  })

  it('reports an empty, stale snapshot rather than inventing rates', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ data: [] }) }))
    const snap = await fetchNbeSnapshot(Date.parse('2026-12-13T10:00:00Z'))
    expect(snap.rates).toEqual([])
    expect(snap.stale).toBe(true)
    expect(snap.observedAt).toBeNull()
  })

  it('uses allLastprice.USD as the current price when the source has one', async () => {
    const now = Date.parse('2026-12-15T06:00:00Z')
    const t = Math.floor(now / 1000)
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        allLastprice: { USD: 193.5, EUR: 208.1, GBP: null },
        range: { max: '193.78', min: '191.93' },
        historicalPrices: [{ time: t - 86400, value: { USD: 192.2 } }],
      }),
    }))
    const snap = await fetchParallelSnapshot(now)
    expect(snap.rates.find((r) => r.code === 'USD')?.rate).toBe(193.5)
    expect(snap.rates.find((r) => r.code === 'EUR')?.rate).toBe(208.1)
    expect(snap.observedAt).toBe(new Date(now).toISOString())
    expect(snap.stale).toBe(false)
  })

  it('skips a partial-day value in the daily history and keeps the last real day', async () => {
    const now = Date.parse('2026-12-15T06:00:00Z')
    const t = Math.floor(now / 1000)
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        allLastprice: { USD: null },
        range: { max: '193.78', min: '191.93' },
        historicalPrices: [
          { time: t - 3 * 86400, value: { USD: 193.99 } },
          { time: t - 2 * 86400, value: { USD: 92.89 } },
          { time: t - 86400, value: { USD: 0 } },
          { time: t, value: { USD: 0 } },
        ],
      }),
    }))
    const history = await getParallelHistory(now)
    expect(history.points.map((p) => p.value.USD)).toEqual([193.99])
    expect(history.stale).toBe(false)
  })

  it('drops readings far outside the source range, such as a 128 hourly average', async () => {
    const now = Date.parse('2026-12-15T06:00:00Z')
    const t = Math.floor(now / 1000)
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        range: { max: '193.78', min: '191.93' },
        historicalPrices: [
          { time: t - 7200, value: { USD: 192.2 } },
          { time: t - 3600, value: { USD: 128.2 } },
        ],
      }),
    }))
    const history = await getParallelHistory(now)
    expect(history.points.map((p) => p.value.USD)).toEqual([192.2])
    const snap = await fetchParallelSnapshot(now)
    expect(snap.rates.find((r) => r.code === 'USD')?.rate).toBe(192.2)
  })

  it('falls back to the high of the reported range when no reading is usable', async () => {
    const now = Date.parse('2026-12-15T06:00:00Z')
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        range: { max: '193.78', min: '191.93' },
        historicalPrices: [{ time: Math.floor(now / 1000) - 600, value: { USD: 0 } }],
      }),
    }))
    const history = await getParallelHistory(now)
    expect(history.points).toHaveLength(1)
    expect(history.points[0].value.USD).toBe(193.78)
    expect(history.stale).toBe(true)
    expect(history.error).toContain('high')
  })

  it('ignores newer points whose values are null', async () => {
    const now = Date.parse('2026-12-13T10:00:00Z')
    const t = Math.floor(now / 1000)
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        historicalPrices: [
          { time: t - 60, value: { USD: null, EUR: null } },
          { time: t - 7200, value: { USD: 193.5, EUR: 208 } },
        ],
      }),
    }))
    const snap = await fetchParallelSnapshot(now)
    expect(snap.rates.find((r) => r.code === 'USD')?.rate).toBe(193.5)
    expect(snap.observedAt).toBe(new Date((t - 7200) * 1000).toISOString())
  })

  it('builds the parallel snapshot from the newest reading with its own timestamp', async () => {
    const now = Date.parse('2026-12-13T10:00:00Z')
    const t = Math.floor(now / 1000) - 600
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        historicalPrices: [
          { time: t, value: { USD: 193.648, EUR: 208.81 } },
          { time: t - 86400, value: { USD: 190, EUR: 205 } },
        ],
      }),
    }))
    const snap = await fetchParallelSnapshot(now)
    expect(snap.rates.find((r) => r.code === 'USD')?.rate).toBe(193.65)
    expect(snap.observedAt).toBe(new Date(t * 1000).toISOString())
    expect(snap.stale).toBe(false)
    expect(snap.changes.USD.daily?.percent).toBe(1.92)
  })
})
