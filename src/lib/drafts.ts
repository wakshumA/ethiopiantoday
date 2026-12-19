import fs from 'fs'
import path from 'path'
import { randomBytes } from 'crypto'
import type { SourceRef } from '@/lib/article-validation'

export type DraftStatus = 'draft' | 'in_review' | 'approved' | 'published' | 'rejected'
export type DraftAction = 'submit' | 'approve' | 'reject' | 'reopen' | 'publish'

export interface Draft {
  id: string
  title: string
  excerpt: string
  body: string
  category: string
  tags: string[]
  status: DraftStatus
  kind: 'ai_generated' | 'manual'
  sources: SourceRef[]
  // Source text the AI saw, kept so numbers can be re-checked after edits.
  sourceTexts: string[]
  provider?: { name: string; model: string }
  // Replaces the default AI disclosure on published articles.
  disclosure?: string
  // Set by scheduled jobs so a re-run for the same data does not create a second draft.
  idempotencyKey?: string
  rejectionReason?: string
  createdAt: string
  updatedAt: string
  publishedAt?: string
  publishedId?: string
}

const TRANSITIONS: Record<DraftAction, { from: DraftStatus[]; to: DraftStatus }> = {
  submit: { from: ['draft'], to: 'in_review' },
  approve: { from: ['in_review'], to: 'approved' },
  reject: { from: ['draft', 'in_review', 'approved'], to: 'rejected' },
  reopen: { from: ['in_review', 'approved', 'rejected'], to: 'draft' },
  publish: { from: ['approved'], to: 'published' },
}

export function nextStatus(current: DraftStatus, action: DraftAction): DraftStatus | null {
  const t = TRANSITIONS[action]
  return t.from.includes(current) ? t.to : null
}

// Editing reviewed content invalidates the review, so it goes back to draft.
export function statusAfterEdit(current: DraftStatus): DraftStatus | null {
  return current === 'published' ? null : 'draft'
}

const ID_RE = /^draft-[a-z0-9]{6,40}$/

export function isValidDraftId(id: string): boolean {
  return ID_RE.test(id)
}

export function newDraftId(): string {
  return `draft-${Date.now().toString(36)}${randomBytes(3).toString('hex')}`
}

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '')
}

// The draft id suffix keeps slugs unique and stable for a given draft.
export function publishedSlug(draft: Pick<Draft, 'id' | 'title'>): string {
  const base = slugify(draft.title) || 'article'
  return `${base}-${draft.id.slice(-6)}`
}

export function contentDir(): string {
  return process.env.CONTENT_DIR || path.join(process.cwd(), 'data', 'content')
}

function draftsDir() {
  return path.join(contentDir(), 'drafts')
}

export function publishedDir() {
  return path.join(contentDir(), 'published')
}

function writeAtomic(file: string, data: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, data)
  fs.renameSync(tmp, file)
}

export function getDraft(id: string): Draft | null {
  if (!isValidDraftId(id)) return null
  try {
    return JSON.parse(fs.readFileSync(path.join(draftsDir(), `${id}.json`), 'utf-8')) as Draft
  } catch {
    return null
  }
}

export function saveDraft(draft: Draft): Draft {
  if (!isValidDraftId(draft.id)) throw new Error('Invalid draft id')
  const saved = { ...draft, updatedAt: new Date().toISOString() }
  writeAtomic(path.join(draftsDir(), `${draft.id}.json`), JSON.stringify(saved, null, 2))
  return saved
}

export function listDrafts(): Draft[] {
  try {
    return fs
      .readdirSync(draftsDir())
      .filter((f) => f.endsWith('.json'))
      .map((f) => getDraft(f.replace(/\.json$/, '')))
      .filter((d): d is Draft => d !== null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  } catch {
    return []
  }
}

export function findDraftByKey(key: string): Draft | null {
  return listDrafts().find((d) => d.idempotencyKey === key) ?? null
}

export function countAiDraftsSince(sinceMs: number): number {
  return listDrafts().filter((d) => d.kind === 'ai_generated' && Date.parse(d.createdAt) >= sinceMs).length
}

// Returns the configured limit when today's AI generations have used it up, otherwise null.
export function dailyAiLimitReached(): number | null {
  const limit = Number(process.env.AI_DAILY_GENERATION_LIMIT || 10)
  return countAiDraftsSince(Date.now() - 24 * 60 * 60 * 1000) >= limit ? limit : null
}

export type PublishedPost = {
  id: string
  title: string
  excerpt: string
  content: string
  category: string
  author: string
  date: string
  readTime: string
  tags: string[]
  featured: boolean
  aiGenerated: boolean
}

// 'wx' makes a second publish of the same draft fail instead of overwriting.
export function writePublishedPost(draftId: string, post: PublishedPost): 'created' | 'exists' {
  if (!isValidDraftId(draftId)) throw new Error('Invalid draft id')
  const file = path.join(publishedDir(), `${draftId}.json`)
  fs.mkdirSync(publishedDir(), { recursive: true })
  try {
    fs.writeFileSync(file, JSON.stringify(post, null, 2), { flag: 'wx' })
    return 'created'
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') return 'exists'
    throw e
  }
}

function readPostsFrom(dir: string): PublishedPost[] {
  try {
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        try {
          return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')) as PublishedPost
        } catch {
          return null
        }
      })
      .filter((p): p is PublishedPost => p !== null)
  } catch {
    return []
  }
}

export function readPublishedPosts(): PublishedPost[] {
  return readPostsFrom(publishedDir())
}

// Articles committed to the repo; the deploy copies content/ next to server.js.
export function readSeedPosts(): PublishedPost[] {
  return readPostsFrom(path.join(process.cwd(), 'content', 'published'))
}
