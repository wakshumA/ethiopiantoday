export type SourceRef = { title: string; url: string; source: string; publishedAt: string }

export type DraftValidation = {
  untracedNumbers: string[]
  invalidCitations: number[]
  citationCount: number
  errors: string[]
  publishable: boolean
}

const MIN_BODY_CHARS = 300

function stripNoise(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\[\d+(?:\s*,\s*\d+)*\]/g, ' ')
    .replace(/^\s*\d+[.)]\s/gm, ' ')
}

function normalize(raw: string): number {
  return Number(raw.replace(/,/g, ''))
}

export function extractNumbers(text: string): { raw: string; value: number }[] {
  const clean = stripNoise(text)
  const out: { raw: string; value: number }[] = []
  for (const m of clean.matchAll(/\d[\d,]*(?:\.\d+)?%?/g)) {
    const raw = m[0].replace(/,+$/, '')
    const isPercent = raw.endsWith('%')
    const value = normalize(raw.replace('%', ''))
    if (!Number.isFinite(value)) continue
    // Years and single-digit counts are too common in prose to be useful claims.
    if (!isPercent && Number.isInteger(value) && (value < 10 || (value >= 1900 && value <= 2100))) continue
    out.push({ raw, value })
  }
  return out
}

// A number is traced when the same value appears in at least one source text.
export function findUntracedNumbers(body: string, sourceTexts: string[]): string[] {
  const known = new Set(sourceTexts.flatMap((t) => extractNumbers(t).map((n) => n.value)))
  const missing = new Set<string>()
  for (const n of extractNumbers(body)) {
    if (!known.has(n.value)) missing.add(n.raw)
  }
  return [...missing]
}

export function citationIndexes(body: string): number[] {
  const found = new Set<number>()
  for (const m of body.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)) {
    for (const part of m[1].split(',')) found.add(Number(part.trim()))
  }
  return [...found].sort((a, b) => a - b)
}

export function validateDraft(
  body: string,
  sources: SourceRef[],
  sourceTexts: string[]
): DraftValidation {
  const cites = citationIndexes(body)
  const invalidCitations = cites.filter((n) => n < 1 || n > sources.length)
  const untracedNumbers = findUntracedNumbers(body, sourceTexts)

  const errors: string[] = []
  if (sources.length === 0) errors.push('At least one source is required.')
  if (cites.length === 0) errors.push('The article must cite its sources with [n] markers.')
  if (invalidCitations.length) errors.push(`Citations point to missing sources: ${invalidCitations.join(', ')}.`)
  if (untracedNumbers.length) {
    errors.push(`Numbers not found in any source: ${untracedNumbers.join(', ')}. Remove them or add the source.`)
  }
  if (body.trim().length < MIN_BODY_CHARS) errors.push(`The article body is shorter than ${MIN_BODY_CHARS} characters.`)

  return {
    untracedNumbers,
    invalidCitations,
    citationCount: cites.length,
    errors,
    publishable: errors.length === 0,
  }
}
