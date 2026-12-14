import { getParallelSnapshot } from '@/lib/rate-data'
import { snapshotResponse } from '@/lib/rate-response'

export const dynamic = 'force-dynamic'

// Reported by a third-party tracker, not an official or verified market rate.
export async function GET() {
  return snapshotResponse(await getParallelSnapshot(), 'parallel', 3600)
}
