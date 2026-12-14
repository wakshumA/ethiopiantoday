import fs from 'fs'
import path from 'path'
import { randomBytes } from 'crypto'
import type { SourceRef } from '@/lib/article-validation'
import { contentDir } from '@/lib/drafts'
import type { SeriesPoint } from '@/lib/rate-data'

export type SceneVisual = 'title' | 'text' | 'stat' | 'chart'

export interface Scene {
  visual: SceneVisual
  // Short on-screen text.
  headline: string
  // Spoken text; also shown as the subtitle and written to the .srt file.
  narration: string
  stat?: { value: string; label: string }
}

export type VideoStatus = 'script' | 'rendering' | 'ready' | 'failed' | 'approved' | 'rejected'
export type VideoFormat = 'landscape' | 'vertical'

export interface VideoRecord {
  id: string
  draftId: string
  title: string
  status: VideoStatus
  format: VideoFormat
  scenes: Scene[]
  sources: SourceRef[]
  // Sources and numbers the narration may use, copied from the article when the script is made.
  allowedTexts: string[]
  chart?: { code: string; days: number; points: SeriesPoint[]; sourceName: string; observedAt: string }
  provider?: { name: string; model: string }
  tts?: { name: string; voice?: string }
  progress?: { step: string; done: number; total: number }
  durationSec?: number
  files?: { video: string; thumbnail: string; captions: string }
  error?: string
  createdAt: string
  updatedAt: string
}

export const VIDEO_FILES = ['video.mp4', 'thumbnail.png', 'captions.srt'] as const
export type VideoFileName = (typeof VIDEO_FILES)[number]

const ID_RE = /^video-[a-z0-9]{6,40}$/

export function isValidVideoId(id: string): boolean {
  return ID_RE.test(id)
}

export function newVideoId(): string {
  return `video-${Date.now().toString(36)}${randomBytes(3).toString('hex')}`
}

export function videosDir(): string {
  return path.join(contentDir(), 'videos')
}

export function videoDir(id: string): string {
  if (!isValidVideoId(id)) throw new Error('Invalid video id')
  return path.join(videosDir(), id)
}

export function getVideo(id: string): VideoRecord | null {
  if (!isValidVideoId(id)) return null
  try {
    return JSON.parse(fs.readFileSync(path.join(videoDir(id), 'video.json'), 'utf-8')) as VideoRecord
  } catch {
    return null
  }
}

export function saveVideo(video: VideoRecord): VideoRecord {
  const saved = { ...video, updatedAt: new Date().toISOString() }
  const dir = videoDir(video.id)
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'video.json')
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(saved, null, 2))
  fs.renameSync(tmp, file)
  return saved
}

export function listVideos(): VideoRecord[] {
  try {
    return fs
      .readdirSync(videosDir())
      .map((id) => getVideo(id))
      .filter((v): v is VideoRecord => v !== null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  } catch {
    return []
  }
}
