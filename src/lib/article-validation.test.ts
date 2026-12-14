import { describe, expect, it } from 'vitest'
import { citationIndexes, extractNumbers, findUntracedNumbers, validateDraft } from './article-validation'

const src = { title: 't', url: 'https://e.com/1', source: 'S', publishedAt: '2026-12-12T00:00:00Z' }
const filler = ' The report describes how banks adjusted their foreign currency policies this week.'.repeat(5)

describe('extractNumbers', () => {
  it('ignores citation markers, list markers, urls, years and single digits', () => {
    const nums = extractNumbers('1. Intro [12] see https://x.com/a/123 in 2026 with 3 banks')
    expect(nums).toEqual([])
  })

  it('reads comma-separated, decimal and percent figures', () => {
    expect(extractNumbers('Reserves hit 1,250.5 and inflation 13.4% or 15%').map((n) => n.value)).toEqual([1250.5, 13.4, 15])
  })

  it('keeps single-digit percentages', () => {
    expect(extractNumbers('rose 5%').map((n) => n.raw)).toEqual(['5%'])
  })
})

describe('findUntracedNumbers', () => {
  it('passes numbers present in a source and flags the rest', () => {
    const missing = findUntracedNumbers('Inflation was 13.4% and the rate 160.2 [1]', ['Inflation eased to 13.4% in November'])
    expect(missing).toEqual(['160.2'])
  })

  it('matches equal values written differently', () => {
    expect(findUntracedNumbers('about 1,200 firms', ['1200 firms registered'])).toEqual([])
  })
})

describe('citationIndexes', () => {
  it('collects single and grouped markers', () => {
    expect(citationIndexes('a [1] b [2, 3] c [1]')).toEqual([1, 2, 3])
  })
})

describe('validateDraft', () => {
  it('accepts a cited, traced body', () => {
    const v = validateDraft('Prices rose 13.4% [1].' + filler, [src], ['Prices rose 13.4%'])
    expect(v.publishable).toBe(true)
  })

  it('rejects uncited, untraced, out-of-range or too-short bodies', () => {
    expect(validateDraft('No citations here.' + filler, [src], []).publishable).toBe(false)
    expect(validateDraft('Prices rose 99.9% [1].' + filler, [src], ['Prices rose 13.4%']).untracedNumbers).toEqual(['99.9%'])
    expect(validateDraft('Claim [2].' + filler, [src], []).invalidCitations).toEqual([2])
    expect(validateDraft('Short [1].', [src], []).publishable).toBe(false)
    expect(validateDraft('Claim [1].' + filler, [], []).publishable).toBe(false)
  })
})
