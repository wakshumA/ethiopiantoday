'use client'

import { useState } from 'react'

const SEND_CURRENCIES = ['USD', 'GBP', 'EUR', 'SAR', 'AED', 'CAD', 'AUD'] as const
type SendCurrency = typeof SEND_CURRENCIES[number]

type Quote = {
  id: number
  provider: string
  fee: string
  rate: string
}

function value(raw: string) {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

function money(amount: number, currency: string) {
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount)
}

function newQuote(id: number): Quote {
  return { id, provider: '', fee: '', rate: '' }
}

export default function RemittanceQuoteComparer() {
  const [sendAmount, setSendAmount] = useState('100')
  const [sendCurrency, setSendCurrency] = useState<SendCurrency>('USD')
  const [quotes, setQuotes] = useState<Quote[]>([newQuote(1), newQuote(2)])
  const [nextId, setNextId] = useState(3)

  const amount = value(sendAmount)
  const results = quotes.map((quote) => {
    const fee = value(quote.fee)
    const rate = value(quote.rate)
    const payout = rate > 0 && amount > fee ? (amount - fee) * rate : null
    return { quote, fee, rate, payout }
  })
  const validPayouts = results.flatMap((result) => result.payout === null ? [] : [result.payout])
  const bestPayout = validPayouts.length ? Math.max(...validPayouts) : null

  const updateQuote = (id: number, field: keyof Omit<Quote, 'id'>, text: string) => {
    setQuotes((current) => current.map((quote) => quote.id === id ? { ...quote, [field]: text } : quote))
  }

  const addQuote = () => {
    setQuotes((current) => [...current, newQuote(nextId)])
    setNextId((current) => current + 1)
  }

  return (
    <section className="space-y-4" aria-labelledby="remittance-compare-title">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="remittance-compare-title" className="text-xl font-bold text-slate-900 dark:text-white">Compare a remittance quote</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Enter each provider&apos;s quoted fee and ETB rate to compare the amount your recipient would receive.
          </p>
        </div>
        <button type="button" onClick={addQuote} className="shrink-0 rounded-md bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500">
          <span aria-hidden="true" className="mr-1">+</span>Add provider
        </button>
      </header>

      <div className="grid gap-4 rounded-lg border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-900/40 sm:grid-cols-[minmax(0,1fr)_180px] sm:items-end">
        <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>Amount you send</span>
          <div className="flex gap-2">
            <input
              aria-label="Amount to send"
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              value={sendAmount}
              onChange={(event) => setSendAmount(event.target.value)}
              className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2.5 text-right text-base font-semibold tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-600 dark:bg-slate-950 dark:text-white"
            />
            <span className="flex min-w-14 items-center justify-center rounded-md bg-slate-200 px-3 text-sm font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">{sendCurrency}</span>
          </div>
        </label>
        <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>Sending currency</span>
          <select
            aria-label="Sending currency"
            value={sendCurrency}
            onChange={(event) => setSendCurrency(event.target.value as SendCurrency)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-600 dark:bg-slate-950 dark:text-white"
          >
            {SEND_CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
          </select>
        </label>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {results.map(({ quote, fee, rate, payout }, index) => {
          const isBest = payout !== null && payout === bestPayout
          return (
            <article key={quote.id} className={`min-w-0 rounded-lg border p-4 ${isBest ? 'border-teal-500 bg-teal-50/50 dark:border-teal-600 dark:bg-teal-950/20' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/40'}`}>
              <div className="flex items-center gap-2">
                <input
                  aria-label={`Provider ${index + 1} name`}
                  value={quote.provider}
                  onChange={(event) => updateQuote(quote.id, 'provider', event.target.value)}
                  placeholder={`Provider ${index + 1}`}
                  className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-600 dark:bg-slate-950 dark:text-white"
                />
                {isBest && <span className="shrink-0 rounded-full bg-teal-700 px-2.5 py-1 text-[11px] font-bold text-white dark:bg-teal-600">Highest payout</span>}
                <button type="button" onClick={() => setQuotes((current) => current.filter((item) => item.id !== quote.id))} aria-label={`Remove provider ${index + 1}`} title="Remove provider" className="shrink-0 rounded px-2 py-1.5 text-xs text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30 dark:hover:text-rose-400">
                  Remove
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>Provider fee ({sendCurrency})</span>
                  <input
                    aria-label={`Provider ${index + 1} fee`}
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={quote.fee}
                    onChange={(event) => updateQuote(quote.id, 'fee', event.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-right tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-600 dark:bg-slate-950 dark:text-white"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>Quoted rate (ETB/{sendCurrency})</span>
                  <input
                    aria-label={`Provider ${index + 1} quoted rate`}
                    type="number"
                    min="0.0001"
                    step="0.0001"
                    inputMode="decimal"
                    value={quote.rate}
                    onChange={(event) => updateQuote(quote.id, 'rate', event.target.value)}
                    placeholder="Enter quote"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-right tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-600 dark:bg-slate-950 dark:text-white"
                  />
                </label>
              </div>

              <div className="mt-4 flex items-end justify-between gap-3 border-t border-slate-200 pt-3 dark:border-slate-700">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Recipient receives</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">{payout === null ? '—' : money(payout, 'ETB')}</p>
                </div>
                <p className="text-right text-xs text-slate-500 dark:text-slate-400">
                  {rate > 0 ? `${money(Math.max(amount - fee, 0), sendCurrency)} exchanged` : 'Enter a quoted rate'}
                </p>
              </div>
            </article>
          )
        })}
      </div>

      <p className="border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Comparison only: rates and fees must come from each provider&apos;s current quote. This tool does not fetch or estimate provider offers. Confirm the final payout, fees, delivery method, and eligibility before sending.
      </p>
    </section>
  )
}