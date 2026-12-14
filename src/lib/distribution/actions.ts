import path from 'path'
import { getSiteUrl } from '@/lib/blog'
import { ARTICLE_CHANNELS, VIDEO_CHANNELS, composeArticle, composeVideo, escapeTelegram, LIMITS } from '@/lib/distribution/compose'
import {
  API_CHANNELS,
  distKey,
  findLiveByKey,
  getDistribution,
  newDistId,
  saveDistribution,
  type Channel,
  type Distribution,
} from '@/lib/distribution/store'
import { sendTelegramMessage, sendTelegramVideo, telegramConfig } from '@/lib/distribution/telegram'
import { getDraft } from '@/lib/drafts'
import { getVideo, videoDir } from '@/lib/video/store'

export type Result<T = Distribution> = { ok: true; value: T } | { ok: false; status: number; error: string }

const fail = (status: number, error: string): { ok: false; status: number; error: string } => ({ ok: false, status, error })
const STALE_SENDING_MS = 5 * 60 * 1000

export function prepare(channel: Channel, kind: 'article' | 'video', refId: string): Result {
  const key = distKey(channel, kind, refId)
  const existing = findLiveByKey(key)
  if (existing) return fail(409, `Already ${existing.status === 'published' ? 'posted' : 'prepared'} for ${channel} (${existing.id})`)

  const now = new Date().toISOString()
  const base = { id: newDistId(), channel, kind, refId, status: 'prepared' as const, idempotencyKey: key, createdAt: now, updatedAt: now }

  if (kind === 'article') {
    if (!ARTICLE_CHANNELS.includes(channel)) return fail(400, `Articles cannot be shared to ${channel}`)
    const draft = getDraft(refId)
    if (!draft || draft.status !== 'published' || !draft.publishedId) {
      return fail(409, 'Only published articles can be shared, because the post links to the live page')
    }
    const link = `${getSiteUrl()}/blog/${draft.publishedId}`
    const c = composeArticle(channel, draft, link)
    return { ok: true, value: saveDistribution({ ...base, ...c, link }) }
  }

  if (!VIDEO_CHANNELS.includes(channel)) return fail(400, `Videos cannot be shared to ${channel}`)
  const video = getVideo(refId)
  if (!video || video.status !== 'approved') return fail(409, 'Only approved videos can be distributed')
  const draft = getDraft(video.draftId)
  const link = draft?.status === 'published' && draft.publishedId ? `${getSiteUrl()}/blog/${draft.publishedId}` : null
  const c = composeVideo(channel, video, draft, link)
  return { ok: true, value: saveDistribution({ ...base, ...c, link: link ?? undefined }) }
}

export type DistEdit = Partial<Pick<Distribution, 'title' | 'body' | 'hashtags'>>

export function edit(id: string, patch: DistEdit): Result {
  const d = getDistribution(id)
  if (!d) return fail(404, 'Not found')
  if (d.status !== 'prepared') return fail(409, `Cannot edit a post that is ${d.status}`)
  return { ok: true, value: saveDistribution({ ...d, ...patch }) }
}

export function cancel(id: string): Result {
  const d = getDistribution(id)
  if (!d) return fail(404, 'Not found')
  if (d.status === 'published' || d.status === 'sending') return fail(409, `Cannot cancel a post that is ${d.status}`)
  return { ok: true, value: saveDistribution({ ...d, status: 'cancelled' }) }
}

export function markPosted(id: string, url: string): Result {
  const d = getDistribution(id)
  if (!d) return fail(404, 'Not found')
  if (API_CHANNELS.includes(d.channel)) return fail(400, `${d.channel} is posted from here, not marked by hand`)
  if (d.status !== 'prepared' && d.status !== 'failed') return fail(409, `Cannot mark a post that is ${d.status}`)
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return fail(400, 'Enter the full link to the post')
  }
  if (parsed.protocol !== 'https:') return fail(400, 'The link must start with https://')
  const now = new Date().toISOString()
  return { ok: true, value: saveDistribution({ ...d, status: 'published', externalUrl: parsed.toString(), publishedAt: now, error: undefined }) }
}

// The source item is re-checked at send time: it may have been rejected or reopened since it was prepared.
function stillEligible(d: Distribution): string | null {
  if (d.kind === 'article') {
    const draft = getDraft(d.refId)
    return draft?.status === 'published' ? null : 'The article is no longer published'
  }
  const video = getVideo(d.refId)
  return video?.status === 'approved' && video.files ? null : 'The video is no longer approved'
}

export async function send(id: string, now = Date.now()): Promise<Result> {
  const d = getDistribution(id)
  if (!d) return fail(404, 'Not found')
  if (d.channel !== 'telegram') return fail(400, `${d.channel} is posted by hand; use "Mark as posted" after posting`)
  if (d.status === 'published') return { ok: true, value: d }
  if (d.status === 'sending' && now - Date.parse(d.updatedAt) < STALE_SENDING_MS) return fail(409, 'This post is already being sent')
  if (d.status === 'cancelled') return fail(409, 'This post was cancelled')

  const cfg = telegramConfig()
  if (!cfg) return fail(503, 'Telegram is not configured (TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL)')
  const ineligible = stillEligible(d)
  if (ineligible) return fail(409, ineligible)

  const text = escapeTelegram(d.body)
  const limit = d.kind === 'video' ? LIMITS.telegramCaption : LIMITS.telegramMessage
  if (text.length > limit) return fail(422, `The text is over Telegram's ${limit} character limit`)

  // Marked as sending first so a second click or retry cannot post it twice.
  saveDistribution({ ...d, status: 'sending', error: undefined })
  try {
    const result =
      d.kind === 'video'
        ? await sendTelegramVideo(cfg, path.join(videoDir(d.refId), 'video.mp4'), text)
        : await sendTelegramMessage(cfg, text)
    const published = saveDistribution({
      ...d,
      status: 'published',
      externalId: String(result.messageId),
      externalUrl: result.url,
      publishedAt: new Date().toISOString(),
      error: undefined,
    })
    return { ok: true, value: published }
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Send failed'
    console.error('[Distribution] Telegram send failed:', message)
    return { ok: true, value: saveDistribution({ ...d, status: 'failed', error: message.slice(0, 300) }) }
  }
}
