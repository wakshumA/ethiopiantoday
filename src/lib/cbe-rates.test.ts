import { describe, expect, it } from 'vitest'
import { parseCbe } from './cbe-rates'

describe('parseCbe', () => {
  it('reads CBE array response and uses transactional rates', () => {
    const out = parseCbe([{
      Date: '2026-11-12',
      ExchangeRate: [
        { currency: { CurrencyCode: 'USD', CurrencyName: 'US DOLLAR' }, cashBuying: 161.0049, cashSelling: 164.225, transactionalBuying: 161.0049, transactionalSelling: 164.225, weightedAverageBuying: 165.2127, weightedAverageSelling: 164.225 },
        { currency: { CurrencyCode: 'GBP', CurrencyName: 'POUND STERLING' }, cashBuying: 210.5, cashSelling: 214.7, transactionalBuying: 214.539, transactionalSelling: 218.8298 },
      ],
    }])
    expect(out.date).toBe('2026-11-12')
    expect(out.rates).toEqual([
      { code: 'USD', rate: 162.61, buying: 161.0049, selling: 164.225 },
      { code: 'GBP', rate: 216.68, buying: 214.539, selling: 218.8298 },
    ])
  })

  it('falls back to cash rates and returns no data for an empty response', () => {
    const out = parseCbe([{ Date: '2026-11-12', ExchangeRate: [{ currency: { CurrencyCode: 'EUR' }, cashBuying: 185.381, cashSelling: 189.0887 }] }])
    expect(out.rates[0]).toEqual({ code: 'EUR', rate: 187.23, buying: 185.381, selling: 189.0887 })
    expect(parseCbe([]).rates).toEqual([])
  })
})
