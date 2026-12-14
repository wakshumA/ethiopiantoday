import fs from 'fs'

const MAX_VIDEO_BYTES = 50 * 1024 * 1024

export type TelegramConfig = { token: string; chat: string }
export type TelegramResult = { messageId: number; url?: string }

export function telegramConfig(): TelegramConfig | null {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const chat = process.env.TELEGRAM_CHANNEL
  return token && chat ? { token, chat } : null
}

// Public channels addressed by @name have stable message links; private ones do not.
export function messageUrl(chat: string, messageId: number): string | undefined {
  return chat.startsWith('@') ? `https://t.me/${chat.slice(1)}/${messageId}` : undefined
}

async function call(cfg: TelegramConfig, method: string, body: BodyInit, headers?: Record<string, string>): Promise<TelegramResult> {
  let res: Response
  try {
    res = await fetch(`https://api.telegram.org/bot${cfg.token}/${method}`, {
      method: 'POST',
      body,
      headers,
      signal: AbortSignal.timeout(120_000),
    })
  } catch {
    // The request URL contains the bot token, so the underlying error is not passed on.
    throw new Error('Could not reach Telegram')
  }
  const json = (await res.json().catch(() => null)) as { ok?: boolean; description?: string; result?: { message_id?: number } } | null
  if (!res.ok || !json?.ok || typeof json.result?.message_id !== 'number') {
    throw new Error(`Telegram rejected the request: ${json?.description ?? res.status}`)
  }
  return { messageId: json.result.message_id, url: messageUrl(cfg.chat, json.result.message_id) }
}

export function sendTelegramMessage(cfg: TelegramConfig, htmlText: string): Promise<TelegramResult> {
  return call(
    cfg,
    'sendMessage',
    JSON.stringify({ chat_id: cfg.chat, text: htmlText, parse_mode: 'HTML', link_preview_options: { is_disabled: false } }),
    { 'Content-Type': 'application/json' }
  )
}

export async function sendTelegramVideo(cfg: TelegramConfig, videoPath: string, htmlCaption: string): Promise<TelegramResult> {
  const size = fs.statSync(videoPath).size
  if (size > MAX_VIDEO_BYTES) throw new Error('The video is over Telegram’s 50 MB bot upload limit')
  const form = new FormData()
  form.set('chat_id', cfg.chat)
  form.set('caption', htmlCaption)
  form.set('parse_mode', 'HTML')
  form.set('supports_streaming', 'true')
  form.set('video', await fs.openAsBlob(videoPath, { type: 'video/mp4' }), 'video.mp4')
  return call(cfg, 'sendVideo', form)
}
