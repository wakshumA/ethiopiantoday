"use client"
import useSWR from 'swr'

const fetcher = async (url: string) => {
  const res = await fetch(url)
  const json = await res.json()
  return json
}

const BONUS_RANGE_LABEL = 'e.g. +10 to +13 ETB'

export default function RemittanceBonusWidget() {
  const { data: official, isLoading } = useSWR('/api/rates/official', fetcher, { refreshInterval: 60_000 })
  const usd = official?.rates?.find((r: any) => r.code === 'USD')

  const fmt = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(n)

  const getDisplayRate = (r: any) => {
    return r.selling || r.rate
  }

  return (
    <div className="h-full w-full flex flex-col rounded-2xl overflow-hidden shadow-[0_4px_20px_rgba(0,0,0,0.06)] hover:shadow-[0_16px_40px_rgba(0,0,0,0.10)] ring-1 ring-purple-200/30 dark:ring-slate-700/50 bg-gradient-to-br from-white via-purple-50/50 to-pink-50/50 dark:from-slate-800 dark:via-slate-700/70 dark:to-slate-700/50 transition-all duration-500 hover:-translate-y-1">
      {/* Header */}
      <div className="px-4 py-3 bg-gradient-to-br from-blue-500 to-blue-600 text-white dark:from-blue-600 dark:to-blue-700 transition-all duration-300">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <h3 className="text-base sm:text-lg font-extrabold tracking-tight flex items-center gap-2 text-[#FFD700]">
            <span aria-hidden className="text-xl">🎁</span>
            <span className="line-clamp-1">CBE Remittance Bonus</span>
          </h3>
          <div className="text-xs font-bold px-2 py-1 rounded-md bg-white/20 text-white dark:bg-gray-900/40 whitespace-nowrap">
            {BONUS_RANGE_LABEL}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 p-3 sm:p-4">
        <div className="h-full flex flex-col justify-between gap-3">
          <div className="p-2.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30">
            <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <span className="font-bold">Example only:</span> CBE remittance offers may range from +10 to +13 ETB per USD. Amounts, dates and eligibility vary by partner and campaign; confirm the current terms before sending.
            </p>
          </div>

          {/* Rates with Bonus */}
          <div>
            <h4 className="mb-1 text-sm font-bold text-[#D4AF37] dark:text-[#FFD700] tracking-wide">
              Official USD Selling Rate
            </h4>
            {isLoading ? (
              <div className="animate-pulse">
                <div className="h-8 bg-gray-200/70 dark:bg-gray-700/50 rounded" />
              </div>
            ) : (
              <>
                {!usd && <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400">USD rate is unavailable right now.</p>}
                {usd && (
                  <ul className="divide-y divide-gray-200 dark:divide-gray-800">
                    <li className="flex items-center justify-between py-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">USD</span>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-extrabold tabular-nums text-[#D4AF37] dark:text-[#FFD700]">
                          {fmt(getDisplayRate(usd))}
                        </div>
                        <div className="text-xs text-gray-600 dark:text-gray-400">As of {official?.observedAt?.slice(0, 10) ?? 'date unavailable'}</div>
                      </div>
                    </li>
                  </ul>
                )}
              </>
            )}
          </div>

          <div className="pt-2 border-t border-gray-200 dark:border-gray-800">
            <p className="mb-1.5 text-xs font-semibold text-gray-700 dark:text-gray-300">Available through participating providers</p>
            <div className="flex flex-wrap gap-1.5">
              <a href="https://apps.apple.com/us/app/ethiodirect/id1602064491" target="_blank" rel="noopener noreferrer" className="text-xs px-2 py-1 rounded-md bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">EthioDirect</a>
              <a href="https://apps.apple.com/us/app/cashgo/id1559346306" target="_blank" rel="noopener noreferrer" className="text-xs px-2 py-1 rounded-md bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">CashGo</a>
              <span className="text-xs px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">FastPay</span>
              <a href="https://play.google.com/store/apps/details?id=com.westernunion.android.mtapp&pcampaignid=web_share" target="_blank" rel="noopener noreferrer" className="text-xs px-2 py-1 rounded-md bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">Western Union</a>
              <span className="text-xs px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">WegenSend</span>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-400">
            Bonus amount, campaign dates, coverage and eligibility are set by CBE and each provider. Compare the final ETB payout and fees before sending.
          </p>
        </div>
      </div>
    </div>
  )
}
