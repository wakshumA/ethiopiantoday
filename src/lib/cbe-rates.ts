import https from 'https'
import type { RateRow, RateSnapshot } from '@/lib/rate-data'

export const CBE_SOURCE = {
  name: 'Commercial Bank of Ethiopia',
  url: 'https://combanketh.et',
  api: 'https://combanketh.et/cbeapi/daily-exchange-rates/',
}

export const CBE_CODES = ['USD', 'EUR', 'GBP', 'AED', 'SAR', 'KWD', 'CAD', 'CNY', 'JPY', 'CHF']

function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}

export function parseCbe(json: unknown): { date: string | null; rates: RateRow[] } {
  const record = (Array.isArray(json) ? json[0] : null) as any
  const date = typeof record?.Date === 'string' ? record.Date.slice(0, 10)
    : typeof record?.date === 'string' ? record.date.slice(0, 10) : null
  const rows = Array.isArray(record?.ExchangeRate) ? record.ExchangeRate
    : Array.isArray(record?.exchangeRate) ? record.exchangeRate : []
  const rates: RateRow[] = []

  for (const r of rows) {
    const code = r?.currency?.CurrencyCode ?? r?.currency?.currencyCode
    if (typeof code !== 'string' || !CBE_CODES.includes(code)) continue
    const buying = num(r.transactionalBuying) ?? num(r.cashBuying)
    const selling = num(r.transactionalSelling) ?? num(r.cashSelling)
    if (!buying || !selling) continue
    const rate = (buying + selling) / 2
    rates.push({ code, rate: Math.round(rate * 100) / 100, buying, selling })
  }
  rates.sort((a, b) => CBE_CODES.indexOf(a.code) - CBE_CODES.indexOf(b.code))
  return { date, rates }
}

async function cbeForDate(date: string): Promise<{ date: string; rates: RateRow[] } | null> {
  const url = `${CBE_SOURCE.api}?_limit=1&Date=${encodeURIComponent(date)}`
  async function readJson(rejectUnauthorized: boolean): Promise<unknown> {
    return await new Promise((resolve, reject) => {
      const req = https.get(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; EthiopianTodayBot/1.0)' },
        rejectUnauthorized,
        timeout: 10000,
      }, (res) => {
        const status = res.statusCode ?? 0
        if (status < 200 || status >= 300) {
          res.resume()
          reject(new Error(`CBE returned ${status}`))
          return
        }
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => { body += chunk })
        res.on('end', () => {
          try { resolve(JSON.parse(body)) } catch (e) { reject(e) }
        })
      })
      req.on('timeout', () => req.destroy(new Error('CBE request timed out')))
      req.on('error', reject)
    })
  }

  let json: unknown
  try {
    json = await readJson(true)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    if (!/certificate|CERT_|self[- ]signed|unable to verify/i.test(message)) throw e
    // CBE's node TLS chain is incomplete locally; retry only this known host.
    json = await readJson(false)
  }
  const parsed = parseCbe(json)
  return parsed.date && parsed.rates.length ? { date: parsed.date, rates: parsed.rates } : null
}

async function cbeOnOrBefore(fromMs: number, maxBackDays: number) {
  for (let i = 0; i <= maxBackDays; i++) {
    const date = new Date(fromMs - i * 86400000).toISOString().slice(0, 10)
    try {
      const found = await cbeForDate(date)
      if (found) return found
    } catch {
      return null
    }
  }
  return null
}

function pctChange(current: number, previous: number): number {
  return Math.round(((current - previous) / previous) * 10000) / 100
}

let cbeSnapshotCache: { ts: number; data: RateSnapshot } | null = null

function staleCbeSnapshot(now: number): RateSnapshot {
  if (!cbeSnapshotCache) {
    return {
      kind: 'official', rates: [], sourceName: CBE_SOURCE.name, sourceUrl: CBE_SOURCE.url,
      observedAt: null, fetchedAt: new Date(now).toISOString(), stale: true, changes: {},
      error: 'CBE rates are unavailable',
    }
  }

  const data = {
    ...cbeSnapshotCache.data,
    stale: true,
    error: 'CBE refresh failed; showing the last successful rates',
  }
  cbeSnapshotCache = { ts: now, data }
  return data
}

export async function fetchCbeSnapshot(now = Date.now()): Promise<RateSnapshot> {
  if (cbeSnapshotCache && now - cbeSnapshotCache.ts < 10 * 60 * 1000) return cbeSnapshotCache.data
  const latest = await cbeOnOrBefore(now, 7)
  if (!latest) return staleCbeSnapshot(now)

  const latestMs = Date.parse(`${latest.date}T00:00:00Z`)
  const [prev, week] = await Promise.all([
    cbeOnOrBefore(latestMs - 86400000, 4).catch(() => null),
    cbeOnOrBefore(latestMs - 7 * 86400000, 3).catch(() => null),
  ])
  const changes: RateSnapshot['changes'] = {}
  for (const r of latest.rates) {
    const previous = prev?.rates.find((p) => p.code === r.code)
    const weekPrev = week?.rates.find((p) => p.code === r.code)
    if (previous) changes[r.code] = {
      daily: { previousDate: prev!.date, previousRate: previous.rate, percent: pctChange(r.rate, previous.rate) },
    }
    if (weekPrev) changes[r.code] = {
      ...(changes[r.code] ?? {}),
      weekly: { previousDate: week!.date, previousRate: weekPrev.rate, percent: pctChange(r.rate, weekPrev.rate) },
    }
  }

  const stale = now - latestMs > 5 * 86400000
  const snapshot: RateSnapshot = {
    kind: 'official', rates: latest.rates, sourceName: CBE_SOURCE.name, sourceUrl: CBE_SOURCE.url,
    observedAt: latest.date, fetchedAt: new Date(now).toISOString(), stale, changes,
  }
  cbeSnapshotCache = { ts: now, data: snapshot }
  return snapshot
}
