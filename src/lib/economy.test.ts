import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  INDICATORS,
  changeSincePrevious,
  formatValue,
  getIndicator,
  getIndicators,
  isLagging,
  parseWorldBank,
  resetEconomyCache,
} from './economy'

const wbJson = (rows: [string, number | null][]) => [
  { page: 1, lastupdated: '2026-11-11' },
  rows.map(([date, value]) => ({ date, value })),
]

describe('catalog', () => {
  it('has unique slugs and codes, and explanations that contain no figures', () => {
    expect(new Set(INDICATORS.map((i) => i.slug)).size).toBe(INDICATORS.length)
    expect(new Set(INDICATORS.map((i) => i.code)).size).toBe(INDICATORS.length)
    for (const i of INDICATORS) {
      expect(`${i.what} ${i.caveat}`).not.toMatch(/\d/)
    }
    expect(getIndicator('inflation')?.code).toBe('FP.CPI.TOTL.ZG')
    expect(getIndicator('nope')).toBeUndefined()
  })
})

describe('parseWorldBank', () => {
  it('keeps real values oldest first, drops nulls and reads the update date', () => {
    const out = parseWorldBank(wbJson([['2025', 9.8], ['2024', null], ['2023', 7.2]]))
    expect(out.points).toEqual([{ year: 2023, value: 7.2 }, { year: 2025, value: 9.8 }])
    expect(out.lastUpdated).toBe('2026-11-11')
  })

  it('copes with malformed responses', () => {
    expect(parseWorldBank(null).points).toEqual([])
    expect(parseWorldBank([{ message: 'error' }]).points).toEqual([])
  })
})

describe('formatting and change', () => {
  it('formats each unit', () => {
    expect(formatValue('percent', 13.2296)).toBe('13.2%')
    expect(formatValue('usd', 3784387425)).toBe('US$3.78 billion')
    expect(formatValue('usd', 7e8)).toBe('US$700 million')
    expect(formatValue('usd_per_person', 932.7)).toBe('US$933')
    expect(formatValue('etb_per_usd', 82.601)).toBe('82.60 birr')
  })

  it('reports percent series in percentage points and money series in percent', () => {
    expect(changeSincePrevious('percent', [{ year: 2024, value: 8.4 }, { year: 2025, value: 9.8 }])?.text).toBe('+1.4 percentage points vs 2024')
    expect(changeSincePrevious('usd', [{ year: 2023, value: 100 }, { year: 2024, value: 90 }])?.text).toBe('-10% vs 2023')
    expect(changeSincePrevious('usd', [{ year: 2024, value: 1 }])).toBeNull()
  })

  it('flags statistics that are several years old', () => {
    expect(isLagging(2025, new Date('2026-12-13'))).toBe(false)
    expect(isLagging(2019, new Date('2026-12-13'))).toBe(true)
  })
})

describe('getIndicators', () => {
  let dir: string
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-'))
    process.env.CONTENT_DIR = dir
    resetEconomyCache()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    fs.rmSync(dir, { recursive: true, force: true })
    delete process.env.CONTENT_DIR
    resetEconomyCache()
  })

  const ok = () => vi.fn(async () => ({ ok: true, status: 200, json: async () => wbJson([['2025', 9.8], ['2024', 8.4]]) }) as unknown as Response)

  it('loads every indicator, caches the result and saves a copy to disk', async () => {
    const spy = ok()
    vi.stubGlobal('fetch', spy)
    const data = await getIndicators()
    expect(data).toHaveLength(INDICATORS.length)
    expect(data.every((d) => d.series?.points.length === 2)).toBe(true)
    const calls = spy.mock.calls.length
    await getIndicators()
    expect(spy.mock.calls.length).toBe(calls)
    expect(fs.existsSync(path.join(dir, 'economy', 'worldbank.json'))).toBe(true)
  })

  it('falls back to the saved copy, keeping its fetch date, when the API is down', async () => {
    vi.stubGlobal('fetch', ok())
    const first = await getIndicators(Date.parse('2026-12-01T00:00:00Z'))
    resetEconomyCache()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const again = await getIndicators(Date.parse('2026-12-13T00:00:00Z'))
    expect(again[0].error).toBeTruthy()
    expect(again[0].series?.points).toEqual(first[0].series?.points)
    expect(again[0].series?.fetchedAt).toBe('2026-12-01T00:00:00.000Z')
  })

  it('shows no data rather than invented values when nothing was ever fetched', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }) as unknown as Response))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const data = await getIndicators()
    expect(data.every((d) => d.series === null && d.error)).toBe(true)
  })
})
