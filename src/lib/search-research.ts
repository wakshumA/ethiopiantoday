import { SITE_URL } from '@/lib/site'

export type SearchObservation = {
  region: string
  geo: string
  seed: string
  suggestions: string[]
}

export type SearchResearchReport = {
  source: 'Google autocomplete suggestions'
  observedAt: string
  observations: SearchObservation[]
  themes: string[]
  utilityIdeas: string[]
  suggestedPost: string
}

const SEARCHES = [
  { region: 'Ethiopia', geo: 'ET', seed: 'Ethiopia exchange rate' },
  { region: 'Ethiopia', geo: 'ET', seed: 'send money to Ethiopia' },
  { region: 'United States', geo: 'US', seed: 'send money to Ethiopia' },
  { region: 'United Kingdom', geo: 'GB', seed: 'send money to Ethiopia' },
  { region: 'United Arab Emirates', geo: 'AE', seed: 'send money to Ethiopia' },
  { region: 'South Africa', geo: 'ZA', seed: 'send money to Ethiopia' },
] as const

type SearchSeed = (typeof SEARCHES)[number]

export function parseSuggestionResponse(payload: unknown): string[] {
  if (!Array.isArray(payload) || !Array.isArray(payload[1])) return []
  return [...new Set(
    payload[1]
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim())
      .filter((item) => item.length > 0 && item.length <= 120),
  )].slice(0, 8)
}

async function fetchSuggestions(search: SearchSeed): Promise<SearchObservation> {
  const url = new URL('https://suggestqueries.google.com/complete/search')
  url.search = new URLSearchParams({ client: 'firefox', hl: 'en', gl: search.geo, q: search.seed }).toString()
  const response = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; EthiopiaTodayResearch/1.0)' },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(`Autocomplete source returned ${response.status}`)
  return { ...search, suggestions: parseSuggestionResponse(await response.json()) }
}

export function analyzeSuggestions(observations: SearchObservation[]) {
  const all = observations.flatMap((observation) => observation.suggestions.map((suggestion) => ({
    suggestion: suggestion.toLowerCase(),
    region: observation.region,
  })))
  const hasRates = all.some(({ suggestion }) => /exchange rate|dollar to birr|birr to dollar|currency rate/.test(suggestion))
  const hasTransfers = all.some(({ suggestion }) => /send money|remittance|money transfer|transfer fee|best rate/.test(suggestion))
  const hasProviders = all.some(({ suggestion }) => /telebirr|western union|bank account|mobile app/.test(suggestion))

  const themes = [
    ...(hasRates ? ['ETB exchange rates and currency conversion'] : []),
    ...(hasTransfers ? ['Sending money to Ethiopia and comparing transfer value'] : []),
    ...(hasProviders ? ['Remittance providers, apps, and delivery options'] : []),
  ]
  const utilityIdeas = [
    ...(hasRates ? ['Keep a source-dated ETB rate comparison and conversion calculator.'] : []),
    ...(hasTransfers ? ['Prioritize a provider quote comparison showing fees and recipient payout.'] : []),
    ...(hasProviders ? ['Explain provider delivery methods and availability without implying endorsement.'] : []),
  ]
  return { themes, utilityIdeas }
}

export function makeSuggestedXPost(observations: SearchObservation[]): string {
  const rateExample = observations
    .filter((observation) => observation.geo === 'ET')
    .flatMap((observation) => observation.suggestions)
    .find((suggestion) => /exchange rate|dollar to birr|birr to dollar/i.test(suggestion))
  const diasporaExample = observations
    .filter((observation) => observation.geo !== 'ET')
    .flatMap((observation) => observation.suggestions)
    .find((suggestion) => /send money|remittance|best rate|telebirr/i.test(suggestion))
  const examples = [rateExample, diasporaExample].filter((example): example is string => !!example)
  const regionCodes = [...new Set(observations.filter((observation) => observation.suggestions.length > 0).map((observation) => observation.geo))]
  const lead = `Google autocomplete (${regionCodes.join('/')}) surfaced `
  const sample = examples.length ? `“${examples.join('”; “')}”.` : 'exchange-rate and remittance topics.'
  const caveat = ' Suggestions, not search-volume rankings.'
  const link = ` ${SITE_URL}/exchange-rates`
  const full = `${lead}${sample}${caveat}${link}`
  if (full.length <= 280) return full

  const conciseExamples = examples.map((example) => example.slice(0, 42))
  const conciseSample = conciseExamples.length ? `“${conciseExamples.join('”; “')}”.` : 'ETB rates and remittance queries.'
  const concise = `${lead}${conciseSample}${caveat}${link}`
  return concise.length <= 280 ? concise : `${concise.slice(0, 277)}...`
}

export async function researchSearchSuggestions(now = new Date()): Promise<SearchResearchReport> {
  const results = await Promise.allSettled(SEARCHES.map(fetchSuggestions))
  const observations = results.flatMap((result) => result.status === 'fulfilled' && result.value.suggestions.length ? [result.value] : [])
  if (observations.length === 0) throw new Error('Search suggestions are temporarily unavailable')

  const analysis = analyzeSuggestions(observations)
  return {
    source: 'Google autocomplete suggestions',
    observedAt: now.toISOString(),
    observations,
    ...analysis,
    suggestedPost: makeSuggestedXPost(observations),
  }
}