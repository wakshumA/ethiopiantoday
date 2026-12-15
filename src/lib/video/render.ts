import { execFile } from 'child_process'
import fs from 'fs'
import path from 'path'
import { promisify } from 'util'
import ffmpegStatic from 'ffmpeg-static'
import { validationForVideo, VIDEO_DISCLOSURE } from '@/lib/video/script'
import { SIZES, sceneHtml, sourcesHtml, thumbnailHtml, type SlideContext } from '@/lib/video/slides'
import { getVideo, saveVideo, videoDir, type Scene, type VideoRecord } from '@/lib/video/store'
import { getTTS } from '@/lib/video/tts'

const run = promisify(execFile)

const FPS = 25
const TAIL_SECONDS = 0.6
const MIN_SCENE_SECONDS = 3
const WORDS_PER_SECOND = 2.6

export function ffmpegBinary(): string {
  return process.env.FFMPEG_PATH || ffmpegStatic || 'ffmpeg'
}

// ---- pure helpers ----

export function parseDuration(stderr: string): number | null {
  const m = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null
}

export function estimateSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return Math.max(MIN_SCENE_SECONDS, words / WORDS_PER_SECOND)
}

export function splitCaption(text: string, maxWords = 12): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const chunks: string[] = []
  for (let i = 0; i < words.length; i += maxWords) chunks.push(words.slice(i, i + maxWords).join(' '))
  return chunks
}

function stamp(sec: number): string {
  const ms = Math.round(sec * 1000)
  const pad = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`
}

export function buildSrt(cues: { start: number; end: number; text: string }[]): string {
  return cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n')
}

// Each scene's narration is split into short cues spread over the time it is spoken.
export function cuesForScene(text: string, start: number, speechSeconds: number) {
  const chunks = splitCaption(text)
  const total = chunks.reduce((n, c) => n + c.split(' ').length, 0) || 1
  let t = start
  return chunks.map((c) => {
    const len = (c.split(' ').length / total) * speechSeconds
    const cue = { start: t, end: t + len, text: c }
    t += len
    return cue
  })
}

// ---- tool checks ----

export async function renderToolStatus() {
  const ffmpegOk = await run(ffmpegBinary(), ['-version']).then(() => true).catch(() => false)
  let chromeOk = false
  try {
    const puppeteer = await import('puppeteer')
    chromeOk = fs.existsSync(await puppeteer.default.executablePath())
  } catch {
    chromeOk = false
  }
  const tts = await getTTS()
  return { ffmpeg: ffmpegOk, chrome: chromeOk, tts: tts ? tts.name : null }
}

// ---- rendering ----

let renderingId: string | null = null
const STALE_RENDER_MS = 15 * 60 * 1000

export function canStartRender(video: VideoRecord, now = Date.now()): string | null {
  if (video.status === 'approved') return 'Approved videos cannot be re-rendered. Reopen it first.'
  if (video.status === 'rendering' && now - Date.parse(video.updatedAt) < STALE_RENDER_MS) return 'This video is already rendering.'
  if (renderingId && renderingId !== video.id) return 'Another video is rendering. Try again when it finishes.'
  return null
}

function progress(id: string, step: string, done: number, total: number) {
  const v = getVideo(id)
  if (v) saveVideo({ ...v, progress: { step, done, total } })
}

async function audioSeconds(file: string): Promise<number | null> {
  try {
    const { stderr } = await run(ffmpegBinary(), ['-hide_banner', '-i', file, '-f', 'null', '-'])
    return parseDuration(stderr)
  } catch (e) {
    return parseDuration(String((e as { stderr?: string }).stderr ?? ''))
  }
}

export async function renderVideo(id: string): Promise<void> {
  const initial = getVideo(id)
  if (!initial) throw new Error('Video not found')
  const blocked = canStartRender(initial)
  if (blocked) throw new Error(blocked)
  const check = validationForVideo(initial)
  if (!check.publishable) throw new Error(`Fix the script first: ${check.errors.join(' ')}`)

  renderingId = id
  saveVideo({ ...initial, status: 'rendering', error: undefined, progress: { step: 'Starting', done: 0, total: 1 } })

  try {
    const dir = videoDir(id)
    const slidesDir = path.join(dir, 'slides')
    const audioDir = path.join(dir, 'audio')
    fs.rmSync(slidesDir, { recursive: true, force: true })
    fs.rmSync(audioDir, { recursive: true, force: true })
    fs.mkdirSync(slidesDir, { recursive: true })
    fs.mkdirSync(audioDir, { recursive: true })

    const scenes: Scene[] = initial.scenes.filter((s) => s.visual !== 'chart' || initial.chart)
    const closing: Scene = { visual: 'text', headline: 'Sources', narration: VIDEO_DISCLOSURE }
    const total = scenes.length + 1
    const ctxBase = { format: initial.format, total, chart: initial.chart }

    // 1) slides + thumbnail
    progress(id, 'Drawing slides', 0, total)
    const puppeteer = (await import('puppeteer')).default
    const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] })
    try {
      const page = await browser.newPage()
      const shoot = async (html: string, size: { width: number; height: number }, file: string) => {
        await page.setViewport({ ...size, deviceScaleFactor: 1 })
        await page.setContent(html, { waitUntil: 'load' })
        await page.screenshot({ path: file as `${string}.png`, type: 'png' })
      }
      for (let i = 0; i < scenes.length; i++) {
        const ctx: SlideContext = { ...ctxBase, index: i }
        await shoot(sceneHtml(scenes[i], ctx), SIZES[initial.format], path.join(slidesDir, `slide-${i}.png`))
        progress(id, 'Drawing slides', i + 1, total)
      }
      await shoot(
        sourcesHtml(initial.sources, VIDEO_DISCLOSURE, { ...ctxBase, index: scenes.length }),
        SIZES[initial.format],
        path.join(slidesDir, `slide-${scenes.length}.png`)
      )
      await shoot(thumbnailHtml(initial.title), SIZES.thumbnail, path.join(dir, 'thumbnail.png'))
    } finally {
      await browser.close()
    }

    // 2) narration + one clip per slide
    const tts = await getTTS()
    const all = [...scenes, closing]
    const cues: { start: number; end: number; text: string }[] = []
    const clips: string[] = []
    let cursor = 0

    for (let i = 0; i < all.length; i++) {
      progress(id, 'Recording narration and building clips', i, all.length)
      let speech = estimateSeconds(all[i].narration)
      let audioFile: string | null = null
      if (tts) {
        audioFile = path.join(audioDir, `scene-${i}.aiff`)
        await tts.synth(all[i].narration, audioFile)
        speech = (await audioSeconds(audioFile)) ?? speech
      }
      const length = Math.max(MIN_SCENE_SECONDS, speech + TAIL_SECONDS)
      const clip = path.join(dir, `clip-${i}.mp4`)
      const args = ['-y', '-loop', '1', '-framerate', String(FPS), '-i', path.join(slidesDir, `slide-${i}.png`)]
      if (audioFile) args.push('-i', audioFile, '-af', 'apad')
      else args.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo')
      args.push(
        '-t', length.toFixed(2),
        '-c:v', 'libx264', '-tune', 'stillimage', '-pix_fmt', 'yuv420p', '-r', String(FPS),
        '-c:a', 'aac', '-ar', '44100', '-ac', '2', '-b:a', '160k',
        clip
      )
      await run(ffmpegBinary(), args, { maxBuffer: 20 * 1024 * 1024 })
      clips.push(clip)
      cues.push(...cuesForScene(all[i].narration, cursor, speech))
      cursor += length
    }

    // 3) join, captions
    progress(id, 'Joining clips', all.length, all.length)
    fs.writeFileSync(path.join(dir, 'list.txt'), clips.map((c) => `file '${path.basename(c)}'`).join('\n'))
    await run(
      ffmpegBinary(),
      ['-y', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-c', 'copy', '-movflags', '+faststart', 'video.mp4'],
      { cwd: dir, maxBuffer: 20 * 1024 * 1024 }
    )
    fs.writeFileSync(path.join(dir, 'captions.srt'), buildSrt(cues))
    for (const c of clips) fs.rmSync(c, { force: true })
    fs.rmSync(path.join(dir, 'list.txt'), { force: true })

    const done = getVideo(id) ?? initial
    saveVideo({
      ...done,
      status: 'ready',
      progress: undefined,
      error: undefined,
      durationSec: Math.round(cursor * 10) / 10,
      tts: tts ? { name: tts.name, voice: tts.voice } : { name: 'none' },
      files: { video: 'video.mp4', thumbnail: 'thumbnail.png', captions: 'captions.srt' },
    })
  } catch (e) {
    console.error('[Video] Render failed:', e instanceof Error ? e.message : e)
    const cur = getVideo(id) ?? initial
    saveVideo({ ...cur, status: 'failed', progress: undefined, error: (e instanceof Error ? e.message : 'Render failed').slice(0, 300) })
  } finally {
    renderingId = null
  }
}
