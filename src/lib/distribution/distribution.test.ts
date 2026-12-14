import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cancel, edit, markPosted, prepare, send } from './actions'
import { buildHashtags, composeArticle, composeVideo, escapeTelegram, LIMITS, toHashtag } from './compose'
import { getDistribution, listDistributions, saveDistribution } from './store'
import { messageUrl, telegramConfig } from './telegram'
import { saveDraft, type Draft } from '@/lib/drafts'
import { saveVideo, videoDir, type VideoRecord } from '@/lib/video/store'

const draft = (over: Partial<Draft> = {}): Draft => ({
  id: 'draft-abc12345',
  title: 'USD steady against the Birr in December',
  excerpt: 'NBE published rates barely moved over the period.',
  body: 'x',
  category: 'Exchange Rates',
  tags: ['exchange rate', 'NBE', 'birr'],
  status: 'published',
  kind: 'ai_generated',
  sources: [],
  sourceTexts: [],
  publishedId: 'usd-steady-abc123',
  createdAt: '2026-12-13T00:00:00Z',
  updatedAt: '2026-12-13T00:00:00Z',
  ...over,
})

const video = (over: Partial<VideoRecord> = {}): VideoRecord => ({
  id: 'video-abc12345',
  draftId: 'draft-abc12345',
  title: 'USD against the Birr in December',
  status: 'approved',
  format: 'landscape',
  scenes: [],
  sources: [{ title: 'NBE rates', url: 'https://nbe.gov.et', source: 'National Bank of Ethiopia', publishedAt: '2026-12-11T00:00:00Z' }],
  allowedTexts: [],
  files: { video: 'video.mp4', thumbnail: 'thumbnail.png', captions: 'captions.srt' },
  createdAt: '2026-12-13T00:00:00Z',
  updatedAt: '2026-12-13T00:00:00Z',
  ...over,
})

describe('compose', () => {
  it('builds clean hashtags', () => {
    expect(toHashtag('exchange rate')).toBe('#ExchangeRate')
    expect(toHashtag('!!!')).toBeNull()
    expect(buildHashtags(['exchange rate', 'Ethiopia', 'a', 'b', 'c', 'd', 'e'])).toHaveLength(5)
    expect(buildHashtags([])[0]).toBe('#Ethiopia')
  })

  it('writes an article post with the link, AI note and hashtags', () => {
    const c = composeArticle('telegram', draft(), 'https://site.example/blog/x')
    expect(c.body).toContain('https://site.example/blog/x')
    expect(c.body).toContain('AI-assisted summary')
    expect(c.body).toContain('#ExchangeRate')
  })

  it('keeps an X post within 280 characters including the link allowance', () => {
    const c = composeArticle('x', draft({ title: 'word '.repeat(80) }), 'https://site.example/blog/' + 'a'.repeat(100))
    const counted = c.body.replace(/https?:\/\/\S+/g, 'x'.repeat(23)).length
    expect(counted).toBeLessThanOrEqual(LIMITS.x)
  })

  it('adds format cautions for vertical-only platforms', () => {
    expect(composeVideo('tiktok', video(), draft(), null).notes.join(' ')).toMatch(/vertical/)
    expect(composeVideo('tiktok', video({ format: 'vertical' }), draft(), null).notes.join(' ')).not.toMatch(/16:9/)
    expect(composeVideo('instagram', video(), draft(), 'https://x').notes.join(' ')).toMatch(/not clickable/)
  })

  it('builds a YouTube package with sources and a bounded title', () => {
    const c = composeVideo('youtube', video({ title: 't'.repeat(200) }), draft(), 'https://site.example/blog/x')
    expect(c.title.length).toBeLessThanOrEqual(LIMITS.youtubeTitle)
    expect(c.body).toContain('Sources:')
    expect(c.body).toContain('National Bank of Ethiopia')
    expect(c.body).toContain('synthetic (AI) voice')
  })

  it('escapes text for Telegram HTML', () => {
    expect(escapeTelegram('a < b & c > d')).toBe('a &lt; b &amp; c &gt; d')
  })

  it('removes tracking parameters from source links', () => {
    const v = video({ sources: [{ title: 'T', url: 'https://x.com/a?id=2&utm_source=rss&utm_medium=rss', source: 'S', publishedAt: '2026-12-11T00:00:00Z' }] })
    const body = composeVideo('youtube', v, draft(), null).body
    expect(body).toContain('https://x.com/a?id=2')
    expect(body).not.toContain('utm_')
  })
})

describe('telegram helpers', () => {
  it('links only public @channels', () => {
    expect(messageUrl('@ethiotoday', 7)).toBe('https://t.me/ethiotoday/7')
    expect(messageUrl('-1001234', 7)).toBeUndefined()
  })
})

let dir: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'))
  process.env.CONTENT_DIR = dir
  process.env.NEXT_PUBLIC_SITE_URL = 'https://site.example'
  delete process.env.TELEGRAM_BOT_TOKEN
  delete process.env.TELEGRAM_CHANNEL
})
afterEach(() => {
  vi.unstubAllGlobals()
  fs.rmSync(dir, { recursive: true, force: true })
  delete process.env.CONTENT_DIR
  delete process.env.NEXT_PUBLIC_SITE_URL
  delete process.env.TELEGRAM_BOT_TOKEN
  delete process.env.TELEGRAM_CHANNEL
})

const withTelegram = () => {
  process.env.TELEGRAM_BOT_TOKEN = '123:SECRET-TOKEN'
  process.env.TELEGRAM_CHANNEL = '@ethiotoday'
}

const tgOk = (id = 42) =>
  vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: id } }) }) as unknown as Response)

describe('prepare', () => {
  it('only prepares published articles and approved videos', () => {
    saveDraft(draft({ id: 'draft-unpub0001', status: 'approved', publishedId: undefined }))
    expect(prepare('telegram', 'article', 'draft-unpub0001')).toMatchObject({ ok: false, status: 409 })
    saveVideo(video({ id: 'video-ready0001', status: 'ready' }))
    expect(prepare('telegram', 'video', 'video-ready0001')).toMatchObject({ ok: false, status: 409 })
  })

  it('rejects channels that do not suit the content', () => {
    saveDraft(draft())
    expect(prepare('tiktok', 'article', 'draft-abc12345')).toMatchObject({ ok: false, status: 400 })
  })

  it('links to the live page and never prepares the same item and channel twice', () => {
    saveDraft(draft())
    const first = prepare('telegram', 'article', 'draft-abc12345')
    expect(first.ok && first.value.link).toBe('https://site.example/blog/usd-steady-abc123')
    expect(prepare('telegram', 'article', 'draft-abc12345')).toMatchObject({ ok: false, status: 409 })
    expect(prepare('facebook', 'article', 'draft-abc12345').ok).toBe(true)
  })

  it('allows a new attempt after the earlier one is cancelled', () => {
    saveDraft(draft())
    const first = prepare('telegram', 'article', 'draft-abc12345')
    if (!first.ok) throw new Error('setup')
    cancel(first.value.id)
    expect(prepare('telegram', 'article', 'draft-abc12345').ok).toBe(true)
  })
})

describe('edit, cancel and mark as posted', () => {
  it('edits only while prepared', () => {
    saveDraft(draft())
    const p = prepare('facebook', 'article', 'draft-abc12345')
    if (!p.ok) throw new Error('setup')
    expect(edit(p.value.id, { body: 'New text' }).ok).toBe(true)
    markPosted(p.value.id, 'https://facebook.com/post/1')
    expect(edit(p.value.id, { body: 'Again' })).toMatchObject({ ok: false, status: 409 })
  })

  it('records the post link for manual channels and requires https', () => {
    saveDraft(draft())
    const p = prepare('facebook', 'article', 'draft-abc12345')
    if (!p.ok) throw new Error('setup')
    expect(markPosted(p.value.id, 'not a url')).toMatchObject({ ok: false, status: 400 })
    expect(markPosted(p.value.id, 'http://facebook.com/x')).toMatchObject({ ok: false, status: 400 })
    const done = markPosted(p.value.id, 'https://facebook.com/post/1')
    expect(done.ok && done.value.status).toBe('published')
    expect(done.ok && done.value.externalUrl).toBe('https://facebook.com/post/1')
  })

  it('does not let Telegram posts be marked by hand', () => {
    saveDraft(draft())
    const p = prepare('telegram', 'article', 'draft-abc12345')
    if (!p.ok) throw new Error('setup')
    expect(markPosted(p.value.id, 'https://t.me/x/1')).toMatchObject({ ok: false, status: 400 })
  })
})

describe('send to Telegram', () => {
  it('refuses without credentials', async () => {
    saveDraft(draft())
    const p = prepare('telegram', 'article', 'draft-abc12345')
    if (!p.ok) throw new Error('setup')
    expect(await send(p.value.id)).toMatchObject({ ok: false, status: 503 })
  })

  it('posts once, records the message link, and a repeat send is a no-op', async () => {
    withTelegram()
    const spy = tgOk(42)
    vi.stubGlobal('fetch', spy)
    saveDraft(draft())
    const p = prepare('telegram', 'article', 'draft-abc12345')
    if (!p.ok) throw new Error('setup')
    const r = await send(p.value.id)
    expect(r.ok && r.value.status).toBe('published')
    expect(r.ok && r.value.externalUrl).toBe('https://t.me/ethiotoday/42')
    await send(p.value.id)
    expect(spy).toHaveBeenCalledTimes(1)
    const body = JSON.parse((spy.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(body.parse_mode).toBe('HTML')
    expect(body.chat_id).toBe('@ethiotoday')
  })

  it('records a failure without leaking the bot token, and allows a retry', async () => {
    withTelegram()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('connect ECONNREFUSED https://api.telegram.org/bot123:SECRET-TOKEN/sendMessage') }))
    saveDraft(draft())
    const p = prepare('telegram', 'article', 'draft-abc12345')
    if (!p.ok) throw new Error('setup')
    const r = await send(p.value.id)
    expect(r.ok && r.value.status).toBe('failed')
    expect(JSON.stringify(getDistribution(p.value.id))).not.toContain('SECRET-TOKEN')

    vi.stubGlobal('fetch', tgOk(7))
    const retry = await send(p.value.id)
    expect(retry.ok && retry.value.status).toBe('published')
  })

  it('reports Telegram API errors', async () => {
    withTelegram()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ ok: false, description: 'chat not found' }) }) as unknown as Response))
    saveDraft(draft())
    const p = prepare('telegram', 'article', 'draft-abc12345')
    if (!p.ok) throw new Error('setup')
    const r = await send(p.value.id)
    expect(r.ok && r.value.error).toMatch(/chat not found/)
  })

  it('blocks a second send while one is in progress, but not a stale one', async () => {
    withTelegram()
    vi.stubGlobal('fetch', tgOk(9))
    saveDraft(draft())
    const p = prepare('telegram', 'article', 'draft-abc12345')
    if (!p.ok) throw new Error('setup')
    saveDistribution({ ...p.value, status: 'sending' })
    expect(await send(p.value.id)).toMatchObject({ ok: false, status: 409 })
    const later = Date.now() + 10 * 60 * 1000
    const r = await send(p.value.id, later)
    expect(r.ok && r.value.status).toBe('published')
  })

  it('re-checks the source at send time', async () => {
    withTelegram()
    vi.stubGlobal('fetch', tgOk())
    saveDraft(draft())
    const p = prepare('telegram', 'article', 'draft-abc12345')
    if (!p.ok) throw new Error('setup')
    saveDraft(draft({ status: 'rejected' }))
    expect(await send(p.value.id)).toMatchObject({ ok: false, status: 409 })
  })

  it('uploads an approved video as multipart with a caption', async () => {
    withTelegram()
    const spy = tgOk(11)
    vi.stubGlobal('fetch', spy)
    saveDraft(draft())
    saveVideo(video())
    fs.writeFileSync(path.join(videoDir('video-abc12345'), 'video.mp4'), Buffer.from('fake mp4'))
    const p = prepare('telegram', 'video', 'video-abc12345')
    if (!p.ok) throw new Error('setup')
    const r = await send(p.value.id)
    expect(r.ok && r.value.status).toBe('published')
    const form = (spy.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData
    expect(form.get('chat_id')).toBe('@ethiotoday')
    expect(String(form.get('caption'))).toContain('synthetic (AI) voice')
    expect(form.get('video')).toBeInstanceOf(Blob)
  })

  it('lists what was prepared', () => {
    saveDraft(draft())
    prepare('telegram', 'article', 'draft-abc12345')
    prepare('x', 'article', 'draft-abc12345')
    expect(listDistributions()).toHaveLength(2)
    expect(telegramConfig()).toBeNull()
  })
})
