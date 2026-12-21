import type { Metadata } from 'next'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import Section from '@/components/Section'
import HeroSection from '@/components/HeroSection'
import RemittanceBonusWidget from '@/components/RemittanceBonusWidget'
import RemittanceQuoteComparer from '@/components/RemittanceQuoteComparer'
import OfficialRateHistoryLazy from '@/components/OfficialRateHistoryLazy'

const ExchangeRateChart = dynamic(() => import('@/components/ExchangeRateChart'), {
  loading: () => <div className="h-64 rounded-lg bg-gray-200/60 dark:bg-gray-800/50 animate-pulse" />,
  ssr: true,
})

export const metadata: Metadata = {
  title: 'Ethiopian Exchange Rates - Official and Parallel Market',
  description: 'View official Ethiopian Birr rates, reported parallel USD trends, compare remittance provider quotes, and explore NBE rate history.',
  alternates: { canonical: '/exchange-rates' },
}

export default function ExchangeRatesPage() {
  return (
    <div className="space-y-4 sm:space-y-6">
      <HeroSection />

      <div className="p-4 sm:p-6 rounded-3xl bg-gradient-to-br from-white via-amber-50/40 to-teal-50/40 dark:from-slate-800 dark:via-slate-700/70 dark:to-slate-700/50 shadow-[0_4px_20px_rgba(0,0,0,0.06)] ring-1 ring-amber-200/20 dark:ring-slate-700/50">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6 lg:gap-8">
          <div className="xl:col-span-8">
            <Section title="Live Exchange Rate Black Market (Parallel) Trends (24h)">
              <div className="p-4 sm:p-5 lg:p-6 rounded-2xl bg-gradient-to-br from-white via-cyan-50/30 to-teal-50/30 dark:from-slate-800/50 dark:via-slate-700/40 dark:to-slate-700/30 border border-cyan-200/20 dark:border-slate-700/30 shadow-sm">
                <ExchangeRateChart />
              </div>
            </Section>
          </div>
          <div className="xl:col-span-4 flex">
            <RemittanceBonusWidget />
          </div>
        </div>
      </div>

      <RemittanceQuoteComparer />

      <Section title="Official Rate History (NBE)">
        <div className="p-4 sm:p-5 lg:p-6 rounded-2xl bg-gradient-to-br from-white via-cyan-50/30 to-teal-50/30 dark:from-slate-800/50 dark:via-slate-700/40 dark:to-slate-700/30 border border-cyan-200/20 dark:border-slate-700/30 shadow-sm">
          <OfficialRateHistoryLazy />
        </div>
      </Section>

      <div className="flex justify-end">
        <Link href="/calculator" className="inline-flex items-center gap-2 rounded-md bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800 dark:bg-cyan-600 dark:hover:bg-cyan-500">
          Open currency calculator <span aria-hidden>→</span>
        </Link>
      </div>
    </div>
  )
}