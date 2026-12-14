import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ADMIN_COOKIE, verifySessionToken } from '@/lib/admin-session'
import SearchResearchConsole from './SearchResearchConsole'

export const dynamic = 'force-dynamic'

export default async function SearchResearchPage() {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value
  if (!(await verifySessionToken(token, process.env.ADMIN_SESSION_SECRET))) redirect('/admin/login')

  return <SearchResearchConsole />
}