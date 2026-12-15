import { mkdtempSync, rmSync } from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildDailyXRatePost, generateDailyXRatePost, getLatestDailyXRatePost } from './daily-x-rate-post'
import { CBE_SOURCE } from './cbe-rates'
import { NBE_SOURCE, type RateSnapshot } from './rate-data'

const originalContentDir = process.env.CONTENT_DIR
let temporaryContentDir = ''

function snapshot(overrides: Partial<RateSnapshot> = {}): RateSnapshot {
  return {
    kind: 'official',
    rates: [
      { code: 'USD', rate: 163.07, buying: 161.4559, selling: 164.685 },
      { code: 'EUR', rate: 187.16, buying: 185.3029, selling: 189.009 },
      { code: 'GBP', rate: 216.87, buying: 214.7202, selling: 219.0146 },
    ],
    sourceName: CBE_SOURCE.name,
    sourceUrl: CBE_SOURCE.url,
    observedAt: '2026-12-14',
    fetchedAt: '2026-12-14T05:30:00.000Z',
    stale: false,
    changes: {},
    ...overrides,
  }
}

afterEach(() => {
  if (temporaryContentDir) rmSync(temporaryContentDir, { recursive: true, force: true })
  temporaryContentDir = ''
  if (originalContentDir === undefined) delete process.env.CONTENT_DIR
  else process.env.CONTENT_DIR = originalContentDir
})

describe('daily X rate post', () => {
  it('builds a source-dated post with exact rates and stays within the X limit', () => {
    const draft = buildDailyXRatePost(snapshot(), new Date('2026-12-14T05:30:00.000Z'))

    expect(draft?.text).toContain('Official CBE rates | Dec 14, 2026')
    expect(draft?.text).toContain('USD: 161.4559 buy / 164.685 sell ETB')
    expect(draft?.text).toContain('https://combanketh.et')
    expect(draft?.text).toContain('https://ethioexchangerate.com/exchange-rates')
    expect(draft?.text.length).toBeLessThanOrEqual(280)
  })

  it('does not draft stale, incomplete, or undated rates', () => {
    expect(buildDailyXRatePost(snapshot({ stale: true }))).toBeNull()
    expect(buildDailyXRatePost(snapshot({ observedAt: null }))).toBeNull()
    expect(buildDailyXRatePost(snapshot({ rates: snapshot().rates.filter((rate) => rate.code !== 'GBP') }))).toBeNull()
  })

  it('saves one draft per observation date and returns it for the admin page', async () => {
    temporaryContentDir = mkdtempSync(path.join(os.tmpdir(), 'daily-x-rate-post-'))
    process.env.CONTENT_DIR = temporaryContentDir

    const draft = buildDailyXRatePost(snapshot(), new Date('2026-12-14T05:30:00.000Z'))!
    const generation = await generateDailyXRatePost(
      Date.parse('2026-12-14T05:30:00.000Z'),
      async () => snapshot(),
    )

    expect(generation.status).toBe('created')
    expect(getLatestDailyXRatePost()?.text).toBe(draft.text)

    const repeatedGeneration = await generateDailyXRatePost(
      Date.parse('2026-12-14T05:30:00.000Z'),
      async () => snapshot(),
    )
    expect(repeatedGeneration.status).toBe('already_exists')
  })

  it('uses NBE when CBE is stale or has no rate rows', async () => {
    temporaryContentDir = mkdtempSync(path.join(os.tmpdir(), 'daily-x-rate-fallback-'))
    process.env.CONTENT_DIR = temporaryContentDir

    const fallback = snapshot({ sourceName: NBE_SOURCE.name, sourceUrl: NBE_SOURCE.url })
    const result = await generateDailyXRatePost(
      Date.parse('2026-12-14T05:30:00.000Z'),
      async () => snapshot({ stale: true }),
      async () => fallback,
    )

    expect(result.status).toBe('created')
    expect(result.status === 'created' && result.draft.text).toContain('Official NBE rates')
  })
})