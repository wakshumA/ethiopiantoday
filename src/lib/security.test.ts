import { describe, expect, it } from 'vitest'
import { validateBearerToken, OverrideRatesSchema } from './security'

describe('validateBearerToken', () => {
  it('accepts the matching token', () => {
    expect(validateBearerToken('Bearer secret-token', 'secret-token')).toBe(true)
  })

  it('rejects wrong, missing or unconfigured tokens', () => {
    expect(validateBearerToken('Bearer wrong-token!', 'secret-token')).toBe(false)
    expect(validateBearerToken(null, 'secret-token')).toBe(false)
    expect(validateBearerToken('Bearer secret-token', undefined)).toBe(false)
  })

  it('does not accept the old placeholder secret', () => {
    expect(validateBearerToken('Bearer your_secret_token', undefined)).toBe(false)
  })
})

describe('OverrideRatesSchema', () => {
  it('rejects non-positive rates', () => {
    const r = OverrideRatesSchema.safeParse({ kind: 'official', rates: [{ code: 'USD', rate: 0 }] })
    expect(r.success).toBe(false)
  })
})
