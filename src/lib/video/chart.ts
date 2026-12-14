import type { SeriesPoint } from '@/lib/rate-data'

export function lineChartSvg(points: SeriesPoint[], width: number, height: number): string {
  if (points.length < 2) return ''
  const padL = 90
  const padR = 40
  const padT = 40
  const padB = 70
  const values = points.map((p) => p.rate)
  let min = Math.min(...values)
  let max = Math.max(...values)
  // A flat series would otherwise divide by zero and draw on the edge.
  if (max - min < 0.01) {
    min -= 0.5
    max += 0.5
  }
  const span = max - min
  const x = (i: number) => padL + (i / (points.length - 1)) * (width - padL - padR)
  const y = (v: number) => padT + (1 - (v - min + span * 0.1) / (span * 1.2)) * (height - padT - padB)

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.rate).toFixed(1)}`).join(' ')

  const grid = [0, 1, 2, 3, 4]
    .map((k) => {
      const v = min + (span * k) / 4
      const gy = y(v)
      return `<line x1="${padL}" x2="${width - padR}" y1="${gy.toFixed(1)}" y2="${gy.toFixed(1)}" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>` +
        `<text x="${padL - 12}" y="${(gy + 7).toFixed(1)}" text-anchor="end" font-size="22" fill="rgba(255,255,255,0.75)">${v.toFixed(2)}</text>`
    })
    .join('')

  const minIdx = values.indexOf(Math.min(...values))
  const maxIdx = values.indexOf(Math.max(...values))
  const mark = (i: number, color: string, above: boolean) =>
    `<circle cx="${x(i).toFixed(1)}" cy="${y(points[i].rate).toFixed(1)}" r="8" fill="${color}"/>` +
    `<text x="${x(i).toFixed(1)}" y="${(y(points[i].rate) + (above ? -18 : 34)).toFixed(1)}" text-anchor="middle" font-size="24" font-weight="700" fill="${color}">${points[i].rate.toFixed(2)}</text>`

  const last = points.length - 1
  const marks = [mark(maxIdx, '#f2c94c', true), mark(minIdx, '#7fd1ff', false)].join('') +
    (last !== maxIdx && last !== minIdx ? mark(last, '#ffffff', true) : '')

  const label = (i: number, anchor: string) =>
    `<text x="${x(i).toFixed(1)}" y="${height - 20}" text-anchor="${anchor}" font-size="22" fill="rgba(255,255,255,0.75)">${points[i].date}</text>`

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    grid +
    `<path d="${line}" fill="none" stroke="#ffffff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>` +
    marks +
    label(0, 'start') +
    label(last, 'end') +
    `</svg>`
}
