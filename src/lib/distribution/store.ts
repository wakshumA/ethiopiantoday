import fs from 'fs'
import path from 'path'
import { randomBytes } from 'crypto'
import { contentDir } from '@/lib/drafts'

export type Channel = 'telegram' | 'youtube' | 'facebook' | 'instagram' | 'tiktok' | 'x'
export type DistStatus = 'prepared' | 'sending' | 'published' | 'failed' | 'cancelled'

export interface Distribution {
  id: string
  channel: Channel
  kind: 'article' | 'video'
  refId: string
  title: string
  body: string
  hashtags: string[]
  // Public website page for the item, when there is one.
  link?: string
  // Platform-specific cautions shown to the editor (formats, limits, missing credentials).
  notes: string[]
  status: DistStatus
  // One live distribution per channel and item; failed or cancelled ones can be redone.
  idempotencyKey: string
  externalUrl?: string
  externalId?: string
  error?: string
  createdAt: string
  updatedAt: string
  publishedAt?: string
}

export const CHANNELS: Channel[] = ['telegram', 'youtube', 'facebook', 'instagram', 'tiktok', 'x']

// Channels that are posted through an official API from here; the rest are prepared for manual posting.
export const API_CHANNELS: Channel[] = ['telegram']

const ID_RE = /^dist-[a-z0-9]{6,40}$/

export function isValidDistId(id: string): boolean {
  return ID_RE.test(id)
}

export function newDistId(): string {
  return `dist-${Date.now().toString(36)}${randomBytes(3).toString('hex')}`
}

export function distKey(channel: Channel, kind: 'article' | 'video', refId: string): string {
  return `${channel}:${kind}:${refId}`
}

function dir() {
  return path.join(contentDir(), 'distribution')
}

export function getDistribution(id: string): Distribution | null {
  if (!isValidDistId(id)) return null
  try {
    return JSON.parse(fs.readFileSync(path.join(dir(), `${id}.json`), 'utf-8')) as Distribution
  } catch {
    return null
  }
}

export function saveDistribution(d: Distribution): Distribution {
  if (!isValidDistId(d.id)) throw new Error('Invalid distribution id')
  const saved = { ...d, updatedAt: new Date().toISOString() }
  fs.mkdirSync(dir(), { recursive: true })
  const file = path.join(dir(), `${d.id}.json`)
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(saved, null, 2))
  fs.renameSync(tmp, file)
  return saved
}

export function listDistributions(): Distribution[] {
  try {
    return fs
      .readdirSync(dir())
      .filter((f) => f.endsWith('.json'))
      .map((f) => getDistribution(f.replace(/\.json$/, '')))
      .filter((d): d is Distribution => d !== null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  } catch {
    return []
  }
}

export function findLiveByKey(key: string): Distribution | null {
  return listDistributions().find((d) => d.idempotencyKey === key && d.status !== 'failed' && d.status !== 'cancelled') ?? null
}
