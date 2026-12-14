'use client'

import dynamic from 'next/dynamic'

// ssr: false is only allowed from a Client Component; the chart needs the browser for its size.
const OfficialRateHistoryChart = dynamic(() => import('@/components/OfficialRateHistoryChart'), {
  loading: () => (
    <div className="h-64 bg-gradient-to-br from-gray-200/50 to-gray-100/50 dark:from-gray-800/50 dark:to-gray-700/50 rounded-lg animate-pulse" />
  ),
  ssr: false,
})

export default function OfficialRateHistoryLazy() {
  return <OfficialRateHistoryChart />
}
