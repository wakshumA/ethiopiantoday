import { z } from 'zod'
import type { AIProvider } from '@/lib/ai/provider'
import { validateDraft, type SourceRef } from '@/lib/article-validation'
import { newDraftId, type Draft } from '@/lib/drafts'
import { canonicalUrl, type NewsItem } from '@/lib/news'

export const GeneratedArticleSchema = z.object({
  title: z.string().min(10).max(160),
  excerpt: z.string().min(20).max(200),
  body: z.string().min(200),
  tags: z.array(z.string().min(1).max(40)).max(8).default([]),
})

export const AI_DISCLOSURE =
  'This article was drafted with AI from the sources listed above and reviewed by an editor before publication. It summarises published reporting and is not financial advice.'

const SYSTEM_PROMPT = `You are an editor for an Ethiopian economy and finance website.
Write a neutral summary of what the numbered sources report.
Rules:
- Use ONLY facts and numbers that appear in the sources. Never add figures, dates or names from memory.
- Copy numbers exactly as written in the sources; do not round or recompute them. Use plain ASCII hyphens in dates and numbers.
- The title and excerpt follow the same rules as the body.
- Put a citation marker like [1] or [2] after every sentence that states a fact.
- Describe what outlets reported ("according to Capital Ethiopia [1]"); do not present reports as your own findings.
- Do not predict, speculate or give investment advice. If a source states a forecast, attribute it to that source.
- If the sources are too thin to write a useful article, say so briefly instead of inventing detail.
- Write 250-450 words of Markdown with short paragraphs. No headings named "Sources".
Respond with JSON: {"title": string, "excerpt": string (max 160 chars), "body": string, "tags": string[]}.`

export function toSourceRef(item: NewsItem): SourceRef {
  return { title: item.title, url: canonicalUrl(item.link), source: item.source, publishedAt: item.publishedAt }
}

export function buildUserPrompt(items: NewsItem[]): string {
  return items
    .map(
      (it, i) =>
        `[${i + 1}] ${it.source}, ${it.publishedAt.slice(0, 10)}\nTitle: ${it.title}\nExcerpt: ${it.summary || '(none)'}\nURL: ${it.link}`
    )
    .join('\n\n')
}

export async function generateDraft(items: NewsItem[], provider: AIProvider): Promise<Draft> {
  if (items.length === 0) throw new Error('Select at least one source story')

  const generated = await provider.generateJSON({
    system: SYSTEM_PROMPT,
    user: buildUserPrompt(items),
    schema: GeneratedArticleSchema,
    maxTokens: 4000,
  })

  const sources = items.map(toSourceRef)
  const sourceTexts = items.map((i) => `${i.title}\n${i.summary}`)
  const now = new Date().toISOString()

  return {
    id: newDraftId(),
    title: generated.title.trim(),
    excerpt: generated.excerpt.trim(),
    body: generated.body.trim(),
    category: 'Economic News',
    tags: generated.tags,
    status: 'draft',
    kind: 'ai_generated',
    sources,
    sourceTexts,
    provider: { name: provider.name, model: provider.model },
    createdAt: now,
    updatedAt: now,
  }
}

export function validationFor(draft: Draft) {
  // The title and description are public too, so their figures must be traceable like the body's.
  return validateDraft(`${draft.title}\n${draft.excerpt}\n${draft.body}`, draft.sources, draft.sourceTexts)
}

// Citations and the AI disclosure are appended here so the model cannot alter them.
export function renderPublishedContent(draft: Draft): string {
  const refs = draft.sources
    .map((s, i) => `${i + 1}. [${s.title.replace(/[\[\]]/g, '')}](${s.url.replace(/\)/g, '%29')}), ${s.source}, ${s.publishedAt.slice(0, 10)}`)
    .join('\n')
  const disclosure = draft.kind === 'ai_generated' ? `\n\n*${draft.disclosure ?? AI_DISCLOSURE}*` : ''
  return `${draft.body.trim()}\n\n## Sources\n\n${refs}${disclosure}`
}
