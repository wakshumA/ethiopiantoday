import type { Draft } from '@/lib/drafts'
import type { Channel } from '@/lib/distribution/store'
import type { VideoRecord } from '@/lib/video/store'

export type Composed = { title: string; body: string; hashtags: string[]; notes: string[] }

export const ARTICLE_CHANNELS: Channel[] = ['telegram', 'facebook', 'x']
export const VIDEO_CHANNELS: Channel[] = ['telegram', 'youtube', 'facebook', 'instagram', 'tiktok']

export const LIMITS = { telegramMessage: 4096, telegramCaption: 1024, youtubeTitle: 100, youtubeDescription: 5000, x: 280, caption: 2200 }

const AI_NOTE = 'AI-assisted summary of the cited sources'
const VIDEO_NOTE = 'Narrated with a synthetic (AI) voice. Not financial advice.'

export function toHashtag(tag: string): string | null {
  const words = tag.replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return null
  return '#' + words.map((w) => w[0].toUpperCase() + w.slice(1)).join('')
}

export function buildHashtags(tags: string[], max = 5): string[] {
  const out: string[] = []
  for (const t of ['Ethiopia', ...tags]) {
    const h = toHashtag(t)
    if (h && !out.some((x) => x.toLowerCase() === h.toLowerCase())) out.push(h)
  }
  return out.slice(0, max)
}

// Kept local because this module is also bundled into the admin page.
function canonicalUrl(link: string): string {
  try {
    const u = new URL(link)
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$|ocid$)/i.test(key)) u.searchParams.delete(key)
    }
    return u.toString()
  } catch {
    return link
  }
}

export function escapeTelegram(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function truncate(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, Math.max(0, max - 1)).trimEnd() + '…'
}

export function composeArticle(channel: Channel, draft: Draft, link: string): Composed {
  const hashtags = buildHashtags(draft.tags)
  const ai = draft.kind === 'ai_generated' ? AI_NOTE : ''
  const notes: string[] = []

  if (channel === 'x') {
    // Links count as 23 characters on X regardless of length.
    const tags = hashtags.slice(0, 2).join(' ')
    const room = LIMITS.x - 23 - 2 - tags.length - 2
    const body = `${truncate(draft.title, Math.max(20, room))}\n${link}\n${tags}`.trim()
    if (ai) notes.push(`${AI_NOTE} is in the article itself; add it here if you have room.`)
    return { title: draft.title, body, hashtags, notes }
  }

  const lines = [draft.title, '', draft.excerpt, '', link]
  if (ai) lines.push('', ai)
  lines.push('', hashtags.join(' '))
  const body = lines.join('\n').trim()
  if (channel === 'telegram' && body.length > LIMITS.telegramMessage) notes.push('Over the Telegram message limit; shorten it.')
  return { title: draft.title, body, hashtags, notes }
}

export function composeVideo(channel: Channel, video: VideoRecord, draft: Draft | null, link: string | null): Composed {
  const hashtags = buildHashtags(draft?.tags ?? [])
  const notes: string[] = []
  const sources = video.sources.map((s) => `- ${s.source}: ${s.title} (${s.publishedAt.slice(0, 10)}) ${canonicalUrl(s.url)}`).join('\n')
  const lines: string[] = []

  if (video.format === 'landscape' && (channel === 'tiktok' || channel === 'instagram')) {
    notes.push('This video is 16:9 landscape. TikTok and Instagram Reels expect 9:16 vertical, so make a vertical version first.')
  }
  if (video.format === 'vertical' && channel === 'youtube') {
    notes.push('Vertical videos up to three minutes can appear as YouTube Shorts; longer ones are treated as regular videos.')
  }

  if (channel === 'youtube') {
    lines.push(draft?.excerpt ?? '', '')
    if (link) lines.push(`Read the full article: ${link}`, '')
    lines.push('Sources:', sources, '', VIDEO_NOTE, '', hashtags.join(' '))
    const body = lines.join('\n').trim()
    if (body.length > LIMITS.youtubeDescription) notes.push('Description is over 5,000 characters; shorten it.')
    const title = truncate(video.title, LIMITS.youtubeTitle)
    notes.push('Mark the audience as "not made for kids". Add captions by uploading the .srt file.')
    return { title, body, hashtags, notes }
  }

  lines.push(video.title, '')
  if (draft?.excerpt) lines.push(draft.excerpt, '')
  if (link) lines.push(link, '')
  lines.push(VIDEO_NOTE, '', hashtags.join(' '))
  let body = lines.join('\n').trim()
  const cap = channel === 'telegram' ? LIMITS.telegramCaption : LIMITS.caption
  if (body.length > cap) {
    notes.push(`Caption was shortened to fit ${cap} characters.`)
    body = truncate(body, cap)
  }
  if (channel === 'instagram') notes.push('Links in Instagram captions are not clickable; put the link in your bio.')
  return { title: video.title, body, hashtags, notes }
}
