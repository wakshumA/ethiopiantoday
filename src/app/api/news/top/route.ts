import { NextResponse } from 'next/server'
import { join } from 'path'
import { stat, readFile } from 'fs/promises'
import { getCachedNews, getNews } from '@/lib/news-server'

export async function GET(req: Request) {
  try {
    console.log('[News API] Request received')
    const url = new URL(req.url)
    const fresh = url.searchParams.get('fresh') === '1'
    
    // If a pre-fetched file exists and isn't stale (24h), serve it first
    if (!fresh) {
      try {
        const fp = join(process.cwd(), 'public', 'news-top.json')
        const s = await stat(fp)
        const ageMs = Date.now() - s.mtimeMs
        console.log('[News API] Found cached file, age:', ageMs / 1000 / 60, 'minutes')
        if (ageMs < 24 * 60 * 60 * 1000) {
          const txt = await readFile(fp, 'utf8')
          const json = JSON.parse(txt)
          const items = Array.isArray(json?.items) ? json.items as any[] : []
          console.log('[News API] Serving cached file with', items.length, 'items')
          return NextResponse.json({ items, cached: true }, { headers: { 'Cache-Control': 's-maxage=600, stale-while-revalidate=300' } })
        }
      } catch (e) {
        console.log('[News API] No cached file or error reading it')
      }
    }
    const cached = fresh ? null : getCachedNews()
    if (cached) {
      console.log('[News API] Serving in-memory cache with', cached.length, 'items')
      return NextResponse.json({ items: cached, cached: true }, { headers: { 'Cache-Control': 's-maxage=240, stale-while-revalidate=60' } })
    }

    const top = await getNews(fresh)
    console.log('[News API] Returning', top.length, 'items')
    return NextResponse.json({ items: top, cached: false }, { headers: { 'Cache-Control': 's-maxage=240, stale-while-revalidate=60' } })
  } catch (e) {
    console.error('[News API] Error:', e)
    return NextResponse.json({ items: [], error: (e as Error).message }, { status: 200 })
  }
}
