import ExchangeCalculator from '@/components/ExchangeCalculator'

export const metadata = {
  title: 'USD to ETB Currency Calculator - Ethiopian Today',
  description: 'Convert USD and Ethiopian Birr using the latest official and reported parallel-market rates.',
  alternates: { canonical: '/calculator' },
}

export default function CalculatorPage() {
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">USD to ETB Calculator</h1>
        <p className="text-slate-600 dark:text-slate-400">
          Compare a conversion using official or reported parallel-market rates.
        </p>
      </header>
      <ExchangeCalculator />
    </div>
  )
}