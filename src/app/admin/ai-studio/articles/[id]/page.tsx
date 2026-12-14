import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdminPage } from '@/lib/admin-page'
import { validationFor } from '@/lib/article-generator'
import { getDraft } from '@/lib/drafts'
import DraftEditor from './DraftEditor'

export const dynamic = 'force-dynamic'

export default async function DraftPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  await requireAdminPage()
  const draft = getDraft(params.id)
  if (!draft) notFound()

  return (
    <div className="space-y-6">
      <Link href="/admin/ai-studio/articles" className="text-sm text-blue-600 hover:underline">Back to Article Studio</Link>
      <DraftEditor initialDraft={draft} initialValidation={validationFor(draft)} />
    </div>
  )
}
