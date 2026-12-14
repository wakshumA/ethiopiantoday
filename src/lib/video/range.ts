export type ByteRange = { start: number; end: number }

// Returns null for no Range header, 'invalid' when it cannot be satisfied, otherwise the clamped range.
export function parseRange(header: string | null, size: number): ByteRange | null | 'invalid' {
  if (!header) return null
  const m = header.match(/^bytes=(\d*)-(\d*)$/)
  if (!m || (m[1] === '' && m[2] === '')) return 'invalid'
  let start = m[1] === '' ? size - Number(m[2]) : Number(m[1])
  let end = m[1] === '' || m[2] === '' ? size - 1 : Number(m[2])
  start = Math.max(0, start)
  end = Math.min(size - 1, end)
  return start > end || start >= size ? 'invalid' : { start, end }
}
