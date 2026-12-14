import { renderPublishedContent, validationFor } from '@/lib/article-generator'
import {
  getDraft,
  nextStatus,
  publishedSlug,
  saveDraft,
  statusAfterEdit,
  writePublishedPost,
  type Draft,
  type DraftAction,
} from '@/lib/drafts'

export type ActionResult =
  | { ok: true; draft: Draft }
  | { ok: false; status: number; error: string }

export type DraftEdit = Partial<Pick<Draft, 'title' | 'excerpt' | 'body' | 'category' | 'tags'>>

export function editDraft(id: string, edit: DraftEdit): ActionResult {
  const draft = getDraft(id)
  if (!draft) return { ok: false, status: 404, error: 'Draft not found' }
  const status = statusAfterEdit(draft.status)
  if (!status) return { ok: false, status: 409, error: 'Published articles cannot be edited here' }
  return { ok: true, draft: saveDraft({ ...draft, ...edit, status, rejectionReason: undefined }) }
}

export function applyAction(id: string, action: DraftAction, reason?: string): ActionResult {
  const draft = getDraft(id)
  if (!draft) return { ok: false, status: 404, error: 'Draft not found' }

  // Re-running publish on a published draft is a no-op, so retries cannot duplicate it.
  if (action === 'publish' && draft.status === 'published') return { ok: true, draft }

  const to = nextStatus(draft.status, action)
  if (!to) return { ok: false, status: 409, error: `Cannot ${action} an article that is ${draft.status}` }

  if (action === 'approve' || action === 'publish') {
    const v = validationFor(draft)
    if (!v.publishable) return { ok: false, status: 422, error: v.errors.join(' ') }
  }

  if (action === 'publish') {
    const slug = publishedSlug(draft)
    const now = new Date().toISOString()
    // An existing file means an earlier attempt wrote the post but did not finish saving the draft.
    writePublishedPost(draft.id, {
      id: slug,
      title: draft.title,
      excerpt: draft.excerpt,
      content: renderPublishedContent(draft),
      category: draft.category,
      author: 'Ethiopian Today',
      date: now,
      readTime: `${Math.max(1, Math.ceil(draft.body.split(/\s+/).length / 200))} min read`,
      tags: draft.tags,
      featured: false,
      aiGenerated: draft.kind === 'ai_generated',
    })
    return { ok: true, draft: saveDraft({ ...draft, status: to, publishedAt: now, publishedId: slug }) }
  }

  return {
    ok: true,
    draft: saveDraft({ ...draft, status: to, rejectionReason: action === 'reject' ? reason?.slice(0, 500) : undefined }),
  }
}
