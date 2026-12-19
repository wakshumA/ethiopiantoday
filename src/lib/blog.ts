import { marked } from 'marked'
import sanitizeHtml from 'sanitize-html'
import { readPublishedPosts, readSeedPosts } from '@/lib/drafts'
import { SITE_URL } from '@/lib/site'

export interface BlogPost {
  id: string
  title: string
  excerpt: string
  content: string
  category: string
  author: string
  date: string
  readTime: string
  tags: string[]
  featured: boolean
  aiGenerated?: boolean
}

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || SITE_URL).replace(/\/+$/, '')
}

export function getAllPosts(): BlogPost[] {
  const seen = new Set<string>()
  return [...readPublishedPosts(), ...readSeedPosts()]
    .filter((p) => p && typeof p.id === 'string' && typeof p.title === 'string')
    .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
}

export function getPostById(id: string): BlogPost | undefined {
  return getAllPosts().find((p) => p.id === id)
}

export function getRelatedPosts(post: BlogPost, limit = 3): BlogPost[] {
  const tags = new Set(post.tags ?? [])
  return getAllPosts()
    .filter((p) => p.id !== post.id)
    .map((p) => ({
      p,
      score: (p.category === post.category ? 2 : 0) + (p.tags ?? []).filter((t) => tags.has(t)).length,
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p)
}

// AI-generated content is untrusted, so parsed markdown is always sanitized before rendering.
export function renderMarkdown(content: string): string {
  const html = marked.parse(content ?? '', { async: false, gfm: true }) as string
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(['h1', 'h2', 'h3', 'h4', 'img', 'del']),
    allowedAttributes: {
      a: ['href', 'title', 'rel'],
      img: ['src', 'alt', 'title'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
    },
  })
}

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
