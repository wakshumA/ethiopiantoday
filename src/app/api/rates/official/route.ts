import { fetchCbeSnapshot } from '@/lib/cbe-rates'
import { getOfficialSnapshot } from '@/lib/rate-data'
import { snapshotResponse } from '@/lib/rate-response'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const cbe = await fetchCbeSnapshot()
    if (cbe.rates.length > 0) return snapshotResponse(cbe, 'cbe')
  } catch (e) {
    console.error('[CBE] Official snapshot failed:', e instanceof Error ? e.message : e)
  }

  // Preserve availability if CBE is briefly down: return NBE instead of inventing values.
  return snapshotResponse(await getOfficialSnapshot(true), 'nbe')
}
