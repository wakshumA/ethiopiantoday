// Pure helpers with no server-only imports, so client components can use them too.

export type Unit = 'percent' | 'usd' | 'usd_per_person' | 'etb_per_usd'
export type Point = { year: number; value: number }
export type YearChange = { fromYear: number; text: string }

export function formatValue(unit: Unit, v: number): string {
  switch (unit) {
    case 'percent':
      return `${v.toFixed(1)}%`
    case 'etb_per_usd':
      return `${v.toFixed(2)} birr`
    case 'usd_per_person':
      return `US$${Math.round(v).toLocaleString('en-US')}`
    case 'usd': {
      const abs = Math.abs(v)
      if (abs >= 1e9) return `US$${(v / 1e9).toFixed(2)} billion`
      if (abs >= 1e6) return `US$${(v / 1e6).toFixed(0)} million`
      return `US$${Math.round(v).toLocaleString('en-US')}`
    }
  }
}

// Percent-type series change in percentage points; money-type series change in percent.
export function changeSincePrevious(unit: Unit, points: Point[]): YearChange | null {
  if (points.length < 2) return null
  const last = points[points.length - 1]
  const prev = points[points.length - 2]
  if (unit === 'percent') {
    const d = Math.round((last.value - prev.value) * 10) / 10
    return { fromYear: prev.year, text: `${d > 0 ? '+' : ''}${d.toFixed(1)} percentage points vs ${prev.year}` }
  }
  if (prev.value === 0) return null
  const p = Math.round(((last.value - prev.value) / prev.value) * 10000) / 100
  return { fromYear: prev.year, text: `${p > 0 ? '+' : ''}${p}% vs ${prev.year}` }
}

// Statistics lag the calendar, so a latest year well behind today is called out rather than hidden.
export function isLagging(latestYear: number, now = new Date()): boolean {
  return now.getUTCFullYear() - latestYear > 2
}
