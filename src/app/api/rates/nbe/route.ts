import { getOfficialSnapshot } from '@/lib/rate-data'
import { snapshotResponse } from '@/lib/rate-response'

export const dynamic = 'force-dynamic'

export async function GET() {
  return snapshotResponse(await getOfficialSnapshot(), 'nbe')
}
