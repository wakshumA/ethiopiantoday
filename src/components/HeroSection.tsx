'use client'

import { useEffect, useState } from 'react'
import { useAnimatedNumber } from '@/hooks/useAnimatedNumber'

type HeroRate = { buying: number | null; selling: number | null }
type HeroRates = { usd: HeroRate; eur: HeroRate; gbp: HeroRate }

export default function HeroSection() {
  const [rates, setRates] = useState<HeroRates>({
    usd: { buying: null, selling: null },
    eur: { buying: null, selling: null },
    gbp: { buying: null, selling: null },
  })
  const [asOf, setAsOf] = useState<string | null>(null)
  const [sourceName, setSourceName] = useState('Official source')
  const [stale, setStale] = useState(false)
  const [changes, setChanges] = useState<Record<string, number | undefined>>({})

  const usdBuy = useAnimatedNumber({ value: rates.usd.buying ?? 0, duration: 800, decimals: 4 })
  const usdSell = useAnimatedNumber({ value: rates.usd.selling ?? 0, duration: 800, decimals: 4 })
  const eurBuy = useAnimatedNumber({ value: rates.eur.buying ?? 0, duration: 800, decimals: 4 })
  const eurSell = useAnimatedNumber({ value: rates.eur.selling ?? 0, duration: 800, decimals: 4 })
  const gbpBuy = useAnimatedNumber({ value: rates.gbp.buying ?? 0, duration: 800, decimals: 4 })
  const gbpSell = useAnimatedNumber({ value: rates.gbp.selling ?? 0, duration: 800, decimals: 4 })

  useEffect(() => {
    const fetchRates = async () => {
      try {
        // Fetch from official rates (same source as Currency Converter and CBE Cash Rates)
        const response = await fetch('/api/rates/official')
        const data = await response.json()
        
        if (data.rates && data.rates.length > 0) {
          // Show transactional buy/sell values for the three lead currencies.
          const usdRate = data.rates.find((r: any) => r.code === 'USD')
          const eurRate = data.rates.find((r: any) => r.code === 'EUR')
          const gbpRate = data.rates.find((r: any) => r.code === 'GBP')
          
          const buying = (r: any): number | null => (typeof r?.buying === 'number' && r.buying > 0 ? r.buying : null)
          const selling = (r: any): number | null => (typeof r?.selling === 'number' && r.selling > 0 ? r.selling : null)
          setRates({
            usd: { buying: buying(usdRate), selling: selling(usdRate) },
            eur: { buying: buying(eurRate), selling: selling(eurRate) },
            gbp: { buying: buying(gbpRate), selling: selling(gbpRate) },
          })
          setAsOf(typeof data.observedAt === 'string' ? data.observedAt : null)
          setSourceName(typeof data.sourceName === 'string' && data.sourceName ? data.sourceName : 'Official source')
          setStale(Boolean(data.stale))
          setChanges({
            USD: data.changes?.USD?.daily?.percent,
            EUR: data.changes?.EUR?.daily?.percent,
            GBP: data.changes?.GBP?.daily?.percent,
          })
        }
      } catch (error) {
        console.error('Error fetching official rates:', error)
      }
    }

    fetchRates()
    // Refresh every 30 minutes
    const interval = setInterval(fetchRates, 30 * 60 * 1000)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-blue-600 via-blue-500 to-purple-600 dark:from-blue-900 dark:via-blue-800 dark:to-purple-900 p-2 sm:p-2.5 shadow-lg">
      {/* Decorative Elements */}
      <div className="absolute top-0 right-0 w-12 h-12 bg-white/10 rounded-full blur-xl -translate-y-1/2 translate-x-1/2"></div>
      <div className="absolute bottom-0 left-0 w-8 h-8 bg-purple-500/20 rounded-full blur-lg translate-y-1/2 -translate-x-1/2"></div>
      
      {/* Animated Background Gradient */}
      <div className="absolute inset-0 opacity-30">
        <div className="absolute top-1/4 left-1/4 w-6 h-6 bg-yellow-400 rounded-full mix-blend-multiply filter blur-lg animate-blob"></div>
        <div className="absolute top-1/3 right-1/4 w-6 h-6 bg-pink-400 rounded-full mix-blend-multiply filter blur-lg animate-blob animation-delay-2000"></div>
        <div className="absolute bottom-1/4 left-1/3 w-6 h-6 bg-blue-400 rounded-full mix-blend-multiply filter blur-lg animate-blob animation-delay-4000"></div>
      </div>
      
      <div className="relative z-10">
        <div className="flex items-center gap-1 mb-1.5">
          <h1 className="text-xs sm:text-sm md:text-base font-bold text-white drop-shadow truncate">
            Ethiopian Birr Exchange Rates (Official)
          </h1>
        </div>
        <p className="text-blue-100 text-xs mb-2 max-w-2xl line-clamp-1">
          {sourceName} rates{asOf ? ` as of ${new Date(`${asOf.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })}` : ''}
        </p>
        {stale && (
          <p className="text-xs text-amber-100 mb-2">
            Showing the last available official rates; these may be out of date.
          </p>
        )}
        
        {/* Quick Stats */}
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          <div className="group bg-white/10 backdrop-blur-md rounded-lg p-2 border border-white/20 hover:bg-white/15 transition-all duration-300 hover:scale-105 cursor-pointer relative">
            <div className="absolute -top-1 -right-1 w-2 h-2 bg-green-400 rounded-full animate-ping-slow opacity-75"></div>
            <div className="text-white/80 text-xs mb-0.5 font-medium">USD</div>
            <div className={`text-white text-xs sm:text-sm font-bold value-transition ${usdBuy.isAnimating || usdSell.isAnimating ? 'animate-number-update' : ''}`}>
              {rates.usd.buying === null || rates.usd.selling === null ? '—' : `${usdBuy.displayValue.toFixed(4)} / ${usdSell.displayValue.toFixed(4)}`}
            </div>
            <div className="text-xs text-white/70">Buy / Sell{changes.USD !== undefined && ` · ${changes.USD > 0 ? '+' : ''}${changes.USD}%`}</div>
          </div>
          <div className="group bg-white/10 backdrop-blur-md rounded-lg p-2 border border-white/20 hover:bg-white/15 transition-all duration-300 hover:scale-105 cursor-pointer relative">
            <div className="absolute -top-1 -right-1 w-2 h-2 bg-blue-400 rounded-full animate-ping-slow opacity-75" style={{ animationDelay: '0.4s' }}></div>
            <div className="text-white/80 text-xs mb-0.5 font-medium">EUR</div>
            <div className={`text-white text-xs sm:text-sm font-bold value-transition ${eurBuy.isAnimating || eurSell.isAnimating ? 'animate-number-update' : ''}`}>
              {rates.eur.buying === null || rates.eur.selling === null ? '—' : `${eurBuy.displayValue.toFixed(4)} / ${eurSell.displayValue.toFixed(4)}`}
            </div>
            <div className="text-xs text-white/70">Buy / Sell{changes.EUR !== undefined && ` · ${changes.EUR > 0 ? '+' : ''}${changes.EUR}%`}</div>
          </div>
          <div className="group bg-white/10 backdrop-blur-md rounded-lg p-2 border border-white/20 hover:bg-white/15 transition-all duration-300 hover:scale-105 cursor-pointer relative">
            <div className="absolute -top-1 -right-1 w-2 h-2 bg-cyan-400 rounded-full animate-ping-slow opacity-75" style={{ animationDelay: '0.8s' }}></div>
            <div className="text-white/80 text-xs mb-0.5 font-medium">GBP</div>
            <div className={`text-white text-xs sm:text-sm font-bold value-transition ${gbpBuy.isAnimating || gbpSell.isAnimating ? 'animate-number-update' : ''}`}>
              {rates.gbp.buying === null || rates.gbp.selling === null ? '—' : `${gbpBuy.displayValue.toFixed(4)} / ${gbpSell.displayValue.toFixed(4)}`}
            </div>
            <div className="text-xs text-white/70">Buy / Sell{changes.GBP !== undefined && ` · ${changes.GBP > 0 ? '+' : ''}${changes.GBP}%`}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
