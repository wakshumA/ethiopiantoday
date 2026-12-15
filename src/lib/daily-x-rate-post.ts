import fs from 'fs'
import path from 'path'
import { contentDir } from '@/lib/drafts'
import { fetchCbeSnapshot, CBE_SOURCE } from '@/lib/cbe-rates'
import { getOfficialSnapshot, NBE_SOURCE, type RateSnapshot } from '@/lib/rate-data'
import { SITE_URL } from '@/lib/site'

export type DailyXRatePost = {
  observedAt: string
  sourceName: string
  sourceUrl: string
  text: string
  createdAt: string
}

export type DailyXRatePostResult =
  | { status: 'created' | 'already_exists'; draft: DailyXRatePost }
  | { status: 'skipped'; reason: string }

const CURRENCIES = ['USD', 'EUR', 'GBP'] as const
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function rateDraftPath(date: string): string {
  return path.join(contentDir(), 'x-rate-posts', `${date}.json`)
}

function formatRate(value: number | undefined): string | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? String(value) : null
}

export function buildDailyXRatePost(snapshot: RateSnapshot, createdAt = new Date()): DailyXRatePost | null {
  const observedAt = snapshot.observedAt?.slice(0, 10)
  if (snapshot.stale || !observedAt || !DATE_RE.test(observedAt) || Number.isNaN(Date.parse(`${observedAt}T00:00:00Z`))) return null

  const lines: string[] = []
  for (const code of CURRENCIES) {
    const rate = snapshot.rates.find((item) => item.code === code)
    const buying = formatRate(rate?.buying)
    const selling = formatRate(rate?.selling)
    if (!buying || !selling) return null
    lines.push(`${code}: ${buying} buy / ${selling} sell ETB`)
  }

  const dateLabel = new Date(`${observedAt}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const sourceLabel = snapshot.sourceName === CBE_SOURCE.name ? 'CBE' : snapshot.sourceName === NBE_SOURCE.name ? 'NBE' : snapshot.sourceName
  const text = [
    `Official ${sourceLabel} rates | ${dateLabel}`,
    ...lines,
    `Source: ${snapshot.sourceUrl}`,
    `Rates: ${SITE_URL}/exchange-rates`,
  ].join('\n')

  if (text.length > 280) return null

  return {
    observedAt,
    sourceName: snapshot.sourceName,
    sourceUrl: snapshot.sourceUrl,
    text,
    createdAt: createdAt.toISOString(),
  }
}

function readDailyXRatePost(filePath: string): DailyXRatePost | null {
  try {
    const value = JSON.parse(fs.readFileSync(filePath, 'utf8')) as DailyXRatePost
    if (
      typeof value.observedAt === 'string'
      && DATE_RE.test(value.observedAt)
      && typeof value.sourceName === 'string'
      && typeof value.sourceUrl === 'string'
      && typeof value.text === 'string'
      && value.text.length <= 280
      && typeof value.createdAt === 'string'
    ) return value
  } catch {
    return null
  }
  return null
}

function saveDailyXRatePost(draft: DailyXRatePost): void {
  const filePath = rateDraftPath(draft.observedAt)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const temporaryPath = `${filePath}.${process.pid}.tmp`
  fs.writeFileSync(temporaryPath, JSON.stringify(draft, null, 2))
  fs.renameSync(temporaryPath, filePath)
}

export function getLatestDailyXRatePost(): DailyXRatePost | null {
  try {
    const directory = path.dirname(rateDraftPath('2000-01-01'))
    const files = fs.readdirSync(directory)
      .filter((name) => DATE_RE.test(name.replace(/\.json$/, '')) && name.endsWith('.json'))
      .sort((a, b) => b.localeCompare(a))
    for (const file of files) {
      const draft = readDailyXRatePost(path.join(directory, file))
      if (draft) return draft
    }
  } catch {
    return null
  }
  return null
}

export async function generateDailyXRatePost(
  now = Date.now(),
  loadCbeSnapshot: (now: number) => Promise<RateSnapshot> = fetchCbeSnapshot,
  loadNbeSnapshot: (force: boolean) => Promise<RateSnapshot> = getOfficialSnapshot,
): Promise<DailyXRatePostResult> {
  let snapshot = await loadCbeSnapshot(now)
  if (snapshot.stale || snapshot.rates.length === 0) snapshot = await loadNbeSnapshot(true)

  const draft = buildDailyXRatePost(snapshot, new Date(now))
  if (!draft) return { status: 'skipped', reason: 'Fresh USD, EUR, and GBP official rates are not available' }

  const existing = readDailyXRatePost(rateDraftPath(draft.observedAt))
  if (existing) return { status: 'already_exists', draft: existing }

  saveDailyXRatePost(draft)
  return { status: 'created', draft }
}