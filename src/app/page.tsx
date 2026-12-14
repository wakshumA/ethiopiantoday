import dynamic from 'next/dynamic'
import Section from '@/components/Section'
import RemittanceBonusWidget from '@/components/RemittanceBonusWidget'
import TopNews from '@/components/TopNews'
import AdBanner from '@/components/AdBanner'
import HeroSection from '@/components/HeroSection'
import NewsletterSignup from '@/components/NewsletterSignup'

// Lazy load chart component to improve initial page load
const ExchangeRateChart = dynamic(
  () => import('@/components/ExchangeRateChart'),
  { 
    loading: () => (
      <div className="h-64 bg-gradient-to-br from-gray-200/50 to-gray-100/50 dark:from-gray-800/50 dark:to-gray-700/50 rounded-lg animate-pulse" />
    ),
    ssr: true,
  }
)

// Enable Incremental Static Regeneration: page auto-regenerates every 5 minutes
// This ensures all users (on any machine) get fresh exchange rate data automatically
// without requiring manual refresh
export const revalidate = 300  // 5 minutes in seconds

export default function HomePage() {
  return (
    <div className="space-y-2 sm:space-y-3 lg:space-y-4">
      {/* Hero Section with Stats */}
      <div id="rates" className="animate-fade-in-up">
        <HeroSection />
      </div>

      {/* Exchange Rate Chart and Remittance Bonus - Connected Cards Container */}
      <div className="p-4 sm:p-6 rounded-3xl bg-gradient-to-br from-white via-amber-50/40 to-teal-50/40 dark:from-slate-800 dark:via-slate-700/70 dark:to-slate-700/50 shadow-[0_4px_20px_rgba(0,0,0,0.06)] ring-1 ring-amber-200/20 dark:ring-slate-700/50">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6 lg:gap-8">
          <div className="xl:col-span-8 space-y-2 sm:space-y-3 lg:space-y-4">
            {/* Chart & Exchange Rates - Connected with visual link */}
            <div className="space-y-3 sm:space-y-4">
              <div className="animate-fade-in-up" style={{ animationDelay: '0.1s' }}>
                <Section title="Live Exchange Rate Black Market (Parallel) Trends (24h)">
                    <div className="p-4 sm:p-5 lg:p-6 rounded-2xl bg-gradient-to-br from-white via-cyan-50/30 to-teal-50/30 dark:from-slate-800/50 dark:via-slate-700/40 dark:to-slate-700/30 border border-cyan-200/20 dark:border-slate-700/30 shadow-sm">
                    <ExchangeRateChart />
                  </div>
                </Section>
              </div>
            </div>
          </div>
          <div className="xl:col-span-4 flex animate-fade-in-up" style={{ animationDelay: '0.15s' }}>
            <RemittanceBonusWidget />
          </div>
        </div>
      </div>

      {/* Top Ethiopian News - Full Width */}
      <div id="top-news" className="animate-fade-in-up" style={{ animationDelay: '0.4s' }}>
        <Section title="Top Ethiopian News">
          <TopNews />
        </Section>
      </div>

      {/* Newsletter Signup */}
      <div className="animate-fade-in-up" style={{ animationDelay: '0.45s' }}>
        <NewsletterSignup />
      </div>

      <div className="animate-fade-in-up" style={{ animationDelay: '0.5s' }}>
        <AdBanner position="bottom" />
      </div>
    </div>
  )
}
