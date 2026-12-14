import { describe, expect, it } from 'vitest'
import { analyzeSuggestions, makeSuggestedXPost, parseSuggestionResponse } from './search-research'

describe('search research', () => {
  it('normalizes and deduplicates autocomplete suggestions', () => {
    expect(parseSuggestionResponse(['query', ['  USD to Birr  ', 'USD to Birr', '']])).toEqual(['USD to Birr'])
    expect(parseSuggestionResponse(null)).toEqual([])
  })

  it('identifies rate and remittance utility opportunities from suggestions', () => {
    const analysis = analyzeSuggestions([
      { region: 'Ethiopia', geo: 'ET', seed: 'rates', suggestions: ['Ethiopia exchange rate today', 'dollar to birr'] },
      { region: 'United States', geo: 'US', seed: 'remittance', suggestions: ['send money to Ethiopia best rate', 'Telebirr'] },
    ])

    expect(analysis.themes).toEqual([
      'ETB exchange rates and currency conversion',
      'Sending money to Ethiopia and comparing transfer value',
      'Remittance providers, apps, and delivery options',
    ])
    expect(analysis.utilityIdeas).toHaveLength(3)
  })

  it('labels X copy as suggestions rather than search-volume rankings and stays within the limit', () => {
    const post = makeSuggestedXPost([
      { region: 'Ethiopia', geo: 'ET', seed: 'rates', suggestions: ['Ethiopia exchange rate today black market'] },
      { region: 'United States', geo: 'US', seed: 'remittance', suggestions: ['send money to Ethiopia best rate'] },
    ])

    expect(post.toLowerCase()).toContain('suggestions, not search-volume rankings')
    expect(post).toContain('Ethiopia exchange rate today black market')
    expect(post).toContain('send money to Ethiopia best rate')
    expect(post.length).toBeLessThanOrEqual(280)
  })
})