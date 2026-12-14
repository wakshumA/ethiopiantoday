import fs from 'fs'
import path from 'path'
import { contentDir } from '@/lib/drafts'
import type { Point, Unit } from '@/lib/economy-format'

export * from '@/lib/economy-format'

export interface IndicatorDef {
  slug: string
  code: string
  label: string
  unit: Unit
  topic: 'Growth' | 'Prices' | 'Trade' | 'External' | 'Government'
  // Plain-language explanation. It contains no figures, so it can never go out of date.
  what: string
  caveat: string
}

export const INDICATORS: IndicatorDef[] = [
  {
    slug: 'gdp-growth',
    code: 'NY.GDP.MKTP.KD.ZG',
    label: 'GDP growth',
    unit: 'percent',
    topic: 'Growth',
    what: 'How much the total value of goods and services produced in Ethiopia grew compared with the year before, after removing the effect of price changes.',
    caveat: 'Annual figure. Early estimates for recent years are often revised.',
  },
  {
    slug: 'inflation',
    code: 'FP.CPI.TOTL.ZG',
    label: 'Inflation (consumer prices)',
    unit: 'percent',
    topic: 'Prices',
    what: 'How much the average price of what households buy rose compared with the previous year. Higher inflation means money buys less.',
    caveat: 'Annual average. Monthly inflation from the national statistics office can differ from this yearly figure.',
  },
  {
    slug: 'gdp-per-capita',
    code: 'NY.GDP.PCAP.CD',
    label: 'GDP per person',
    unit: 'usd_per_person',
    topic: 'Growth',
    what: 'The value of the economy divided by the population, expressed in US dollars at the exchange rates of each year.',
    caveat: 'Measured in dollars, so changes in the birr exchange rate move this figure even if output does not change.',
  },
  {
    slug: 'exports',
    code: 'NE.EXP.GNFS.ZS',
    label: 'Exports of goods and services',
    unit: 'percent',
    topic: 'Trade',
    what: 'The value of what Ethiopia sells abroad, as a share of the size of the economy (GDP).',
    caveat: 'A share of GDP, not an amount. It can fall when GDP measured in dollars rises, even if exports grow.',
  },
  {
    slug: 'imports',
    code: 'NE.IMP.GNFS.ZS',
    label: 'Imports of goods and services',
    unit: 'percent',
    topic: 'Trade',
    what: 'The value of what Ethiopia buys from abroad, as a share of the size of the economy (GDP).',
    caveat: 'A share of GDP, not an amount.',
  },
  {
    slug: 'reserves',
    code: 'FI.RES.TOTL.CD',
    label: 'Foreign currency reserves',
    unit: 'usd',
    topic: 'External',
    what: 'The foreign currency and gold held by the central bank, in US dollars. Reserves are used to pay for imports and debt payments in foreign currency.',
    caveat: 'Year-end value as compiled by the World Bank. The central bank may report different or more recent figures.',
  },
  {
    slug: 'remittances',
    code: 'BX.TRF.PWKR.CD.DT',
    label: 'Remittances received',
    unit: 'usd',
    topic: 'External',
    what: 'Money sent home by Ethiopians working abroad and other personal transfers received, in US dollars.',
    caveat: 'Counts only recorded transfers. Money sent through informal channels is not included.',
  },
  {
    slug: 'foreign-direct-investment',
    code: 'BX.KLT.DINV.CD.WD',
    label: 'Foreign direct investment (net inflows)',
    unit: 'usd',
    topic: 'External',
    what: 'New long-term investment by foreign companies and investors in Ethiopian businesses, net of withdrawals, in US dollars.',
    caveat: 'Net figures can be negative. They show money flowing in, not the number of projects.',
  },
  {
    slug: 'exchange-rate',
    code: 'PA.NUS.FCRF',
    label: 'Official exchange rate (yearly average)',
    unit: 'etb_per_usd',
    topic: 'Prices',
    what: 'The average official price of one US dollar in birr over the year.',
    caveat: 'A yearly average. For today’s official rate see the live rates on the home page.',
  },
  {
    slug: 'public-debt',
    code: 'GC.DOD.TOTL.GD.ZS',
    label: 'Central government debt',
    unit: 'percent',
    topic: 'Government',
    what: 'What the central government owes, as a share of the size of the economy (GDP).',
    caveat: 'Reported for only some years, and it does not include all public-sector borrowing.',
  },
]

export function getIndicator(slug: string): IndicatorDef | undefined {
  return INDICATORS.find((i) => i.slug === slug)
}

export type Series = { points: Point[]; lastUpdated: string | null; fetchedAt: string }
export type IndicatorData = { def: IndicatorDef; series: Series | null; error?: string }

export const WORLD_BANK = {
  name: 'World Bank, World Development Indicators',
  license: 'CC BY 4.0',
  api: 'https://api.worldbank.org/v2/country/ETH/indicator',
}

export function sourceUrl(def: IndicatorDef): string {
  return `https://data.worldbank.org/indicator/${def.code}?locations=ET`
}

export function parseWorldBank(json: unknown): { points: Point[]; lastUpdated: string | null } {
  const arr = Array.isArray(json) ? json : []
  const meta = (arr[0] ?? {}) as { lastupdated?: string }
  const rows = (Array.isArray(arr[1]) ? arr[1] : []) as { date?: string; value?: number | null }[]
  const points: Point[] = []
  for (const r of rows) {
    const year = Number(r.date)
    if (Number.isInteger(year) && typeof r.value === 'number' && Number.isFinite(r.value)) points.push({ year, value: r.value })
  }
  points.sort((a, b) => a.year - b.year)
  return { points, lastUpdated: typeof meta.lastupdated === 'string' ? meta.lastupdated : null }
}

// ---- fetching with a disk fallback ----

const TTL_MS = 12 * 60 * 60 * 1000
let memo: { ts: number; data: Record<string, Series> } | null = null

function cacheFile() {
  return path.join(contentDir(), 'economy', 'worldbank.json')
}

function readDisk(): Record<string, Series> {
  try {
    return JSON.parse(fs.readFileSync(cacheFile(), 'utf-8')) as Record<string, Series>
  } catch {
    return {}
  }
}

function writeDisk(data: Record<string, Series>) {
  try {
    fs.mkdirSync(path.dirname(cacheFile()), { recursive: true })
    const tmp = `${cacheFile()}.${process.pid}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(data))
    fs.renameSync(tmp, cacheFile())
  } catch (e) {
    console.error('[Economy] Could not save indicator cache:', e instanceof Error ? e.message : e)
  }
}

export function resetEconomyCache() {
  memo = null
}

async function fetchOne(def: IndicatorDef, now: number): Promise<Series> {
  const url = `${WORLD_BANK.api}/${def.code}?format=json&per_page=80&date=2000:${new Date(now).getUTCFullYear() + 1}`
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
      if (!res.ok) throw new Error(`World Bank returned ${res.status}`)
      const { points, lastUpdated } = parseWorldBank(await res.json())
      if (points.length === 0) throw new Error('No data returned')
      return { points, lastUpdated, fetchedAt: new Date(now).toISOString() }
    } catch (e) {
      lastError = e
    }
  }
  throw lastError
}

export async function getIndicators(now = Date.now()): Promise<IndicatorData[]> {
  if (memo && now - memo.ts < TTL_MS) {
    return INDICATORS.map((def) => ({ def, series: memo!.data[def.slug] ?? null }))
  }

  const stored = readDisk()
  const results = await Promise.allSettled(INDICATORS.map((def) => fetchOne(def, now)))
  const merged: Record<string, Series> = { ...stored }
  const out: IndicatorData[] = []
  let anyFresh = false

  results.forEach((r, i) => {
    const def = INDICATORS[i]
    if (r.status === 'fulfilled') {
      merged[def.slug] = r.value
      anyFresh = true
      out.push({ def, series: r.value })
    } else {
      // The last successful copy keeps its own fetched date, so staleness stays visible.
      console.error(`[Economy] ${def.slug} refresh failed:`, r.reason instanceof Error ? r.reason.message : r.reason)
      out.push({ def, series: stored[def.slug] ?? null, error: 'Live refresh failed' })
    }
  })

  if (anyFresh) writeDisk(merged)
  // Only a complete refresh is memoised, so a partial outage is retried on the next request.
  if (out.every((o) => !o.error)) memo = { ts: now, data: merged }
  return out
}
