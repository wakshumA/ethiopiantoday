import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ADMIN_COOKIE, verifySessionToken } from '@/lib/admin-session'

export async function requireAdminPage(): Promise<void> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value
  if (!(await verifySessionToken(token, process.env.ADMIN_SESSION_SECRET))) {
    redirect('/admin/login')
  }
}
