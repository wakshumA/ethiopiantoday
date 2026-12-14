import { escapeXml, getAllPosts, getSiteUrl } from '@/lib/blog'

// Route handlers are no longer cached by default; this one is safe to cache and refreshes every 15 minutes.
export const dynamic = 'force-static'
export const revalidate = 900

export function GET() {
  const site = getSiteUrl()
  const posts = getAllPosts().slice(0, 30)

  const items = posts
    .map((p) => {
      const link = `${site}/blog/${p.id}`
      return `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${new Date(p.date).toUTCString()}</pubDate>
      <category>${escapeXml(p.category)}</category>
      <description>${escapeXml(p.excerpt)}</description>
    </item>`
    })
    .join('\n')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Ethiopian Today</title>
    <link>${escapeXml(site)}</link>
    <description>Ethiopian exchange rates, economy and finance articles.</description>
    <language>en</language>
    <atom:link href="${escapeXml(site)}/feed.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>`

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=300',
    },
  })
}
