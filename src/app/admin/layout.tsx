import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'AI Studio | Admin',
  robots: { index: false, follow: false },
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="max-w-6xl mx-auto">{children}</div>
}
