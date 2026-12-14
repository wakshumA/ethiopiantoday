import fs from 'fs'
import path from 'path'
import { Readable } from 'stream'
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { parseRange } from '@/lib/video/range'
import { getVideo, isValidVideoId, videoDir, VIDEO_FILES, type VideoFileName } from '@/lib/video/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TYPES: Record<VideoFileName, string> = {
  'video.mp4': 'video/mp4',
  'thumbnail.png': 'image/png',
  'captions.srt': 'text/plain; charset=utf-8',
}

export async function GET(request: Request, props: { params: Promise<{ id: string; name: string }> }) {
  const params = await props.params;
  const denied = await requireAdmin(request)
  if (denied) return denied

  const name = params.name as VideoFileName
  if (!isValidVideoId(params.id) || !VIDEO_FILES.includes(name)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  const video = getVideo(params.id)
  const file = path.join(videoDir(params.id), name)
  if (!video?.files || !fs.existsSync(file)) return NextResponse.json({ error: 'Not rendered yet' }, { status: 404 })

  const size = fs.statSync(file).size
  const range = parseRange(request.headers.get('range'), size)
  const headers: Record<string, string> = {
    'Content-Type': TYPES[name],
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  }
  if (range === 'invalid') {
    return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } })
  }
  if (range) {
    const stream = Readable.toWeb(fs.createReadStream(file, { start: range.start, end: range.end })) as ReadableStream
    return new Response(stream, {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${range.start}-${range.end}/${size}`, 'Content-Length': String(range.end - range.start + 1) },
    })
  }
  const stream = Readable.toWeb(fs.createReadStream(file)) as ReadableStream
  return new Response(stream, { status: 200, headers: { ...headers, 'Content-Length': String(size) } })
}
