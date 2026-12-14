import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AIProvider } from '@/lib/ai/provider'
import { buildUserPrompt, generateDraft, renderPublishedContent } from './article-generator'
import { applyAction, editDraft } from './draft-actions'
import { getDraft, nextStatus, publishedSlug, readPublishedPosts, saveDraft, slugify, statusAfterEdit } from './drafts'
import type { NewsItem } from './news'

const item = (n: number, summary: string): NewsItem => ({
  id: `https://e.com/${n}`,
  title: `Story ${n} about inflation`,
  link: `https://e.com/${n}`,
  publishedAt: '2026-12-12T08:00:00.000Z',
  source: 'Capital Ethiopia',
  summary,
  category: 'Economy',
  relatedIds: [],
})

const BODY =
  'Inflation eased to 13.4% in November according to Capital Ethiopia [1]. ' +
  'The report says food prices drove most of the change, while banks adjusted foreign currency policies [1]. '.repeat(3)

const provider = (body: string): AIProvider => ({
  name: 'mock',
  model: 'mock-1',
  generateJSON: async () =>
    ({ title: 'Inflation eases in November', excerpt: 'Reported inflation fell in November, outlets say.', body, tags: ['inflation'] }) as never,
})

let dir: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'))
  process.env.CONTENT_DIR = dir
})
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
  delete process.env.CONTENT_DIR
})

async function makeDraft(body = BODY) {
  const d = await generateDraft([item(1, 'Inflation eased to 13.4% in November')], provider(body))
  return saveDraft(d)
}

describe('transitions', () => {
  it('only allows the review path forward', () => {
    expect(nextStatus('draft', 'publish')).toBeNull()
    expect(nextStatus('draft', 'approve')).toBeNull()
    expect(nextStatus('draft', 'submit')).toBe('in_review')
    expect(nextStatus('in_review', 'approve')).toBe('approved')
    expect(nextStatus('approved', 'publish')).toBe('published')
    expect(nextStatus('published', 'reject')).toBeNull()
  })

  it('editing resets review but never touches published articles', () => {
    expect(statusAfterEdit('approved')).toBe('draft')
    expect(statusAfterEdit('published')).toBeNull()
  })
})

describe('prompt and rendering', () => {
  it('numbers the sources it gives the model', () => {
    expect(buildUserPrompt([item(1, 'a'), item(2, 'b')])).toContain('[2] Capital Ethiopia, 2026-12-12')
  })

  it('appends sources and the AI disclosure outside the editable body', async () => {
    const d = await makeDraft()
    const out = renderPublishedContent(d)
    expect(out).toContain('## Sources')
    expect(out).toContain('https://e.com/1')
    expect(out).toContain('drafted with AI')
  })
})

describe('publishing workflow', () => {
  it('walks a valid draft through review to publication', async () => {
    const d = await makeDraft()
    expect(applyAction(d.id, 'submit').ok).toBe(true)
    expect(applyAction(d.id, 'approve').ok).toBe(true)
    const pub = applyAction(d.id, 'publish')
    expect(pub.ok && pub.draft.status).toBe('published')
    const posts = readPublishedPosts()
    expect(posts).toHaveLength(1)
    expect(posts[0].aiGenerated).toBe(true)
    expect(posts[0].id).toBe(publishedSlug(d))
  })

  it('publishing twice does not create a second post', async () => {
    const d = await makeDraft()
    applyAction(d.id, 'submit')
    applyAction(d.id, 'approve')
    applyAction(d.id, 'publish')
    expect(applyAction(d.id, 'publish').ok).toBe(true)
    expect(readPublishedPosts()).toHaveLength(1)
  })

  it('refuses to approve a draft with an untraced number', async () => {
    const d = await makeDraft(BODY + ' The rate reached 160.25 [1].')
    applyAction(d.id, 'submit')
    const res = applyAction(d.id, 'approve')
    expect(res.ok).toBe(false)
    expect(!res.ok && res.status).toBe(422)
  })

  it('cannot skip review', async () => {
    const d = await makeDraft()
    const res = applyAction(d.id, 'publish')
    expect(!res.ok && res.status).toBe(409)
    expect(readPublishedPosts()).toHaveLength(0)
  })

  it('editing an approved draft sends it back to draft', async () => {
    const d = await makeDraft()
    applyAction(d.id, 'submit')
    applyAction(d.id, 'approve')
    const res = editDraft(d.id, { excerpt: 'A different description for the article.' })
    expect(res.ok && res.draft.status).toBe('draft')
    expect(getDraft(d.id)?.status).toBe('draft')
  })
})

describe('slugify', () => {
  it('creates url-safe slugs', () => {
    expect(slugify("Ethiopia's Birr: what's next?")).toBe('ethiopia-s-birr-what-s-next')
  })

  it('rejects path-like draft ids', () => {
    expect(getDraft('../../etc/passwd')).toBeNull()
  })
})
