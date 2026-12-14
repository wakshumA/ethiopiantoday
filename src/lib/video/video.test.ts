import { describe, expect, it } from 'vitest'
import type { SeriesPoint } from '@/lib/rate-data'
import { lineChartSvg } from './chart'
import { parseRange } from './range'
import { buildSrt, canStartRender, cuesForScene, estimateSeconds, parseDuration, splitCaption } from './render'
import { validateScene } from './script'
import { escapeHtml, sceneHtml, sourcesHtml, thumbnailHtml } from './slides'
import { isValidVideoId, type Scene, type VideoRecord } from './store'

const pt = (date: string, rate: number): SeriesPoint => ({ date, buying: rate - 1, selling: rate + 1, rate })

describe('lineChartSvg', () => {
  it('draws a line with labelled high, low and end dates', () => {
    const svg = lineChartSvg([pt('2026-12-01', 160), pt('2026-12-02', 158), pt('2026-12-03', 162)], 800, 400)
    expect(svg).toContain('<path')
    expect(svg).toContain('162.00')
    expect(svg).toContain('158.00')
    expect(svg).toContain('2026-12-01')
    expect(svg).toContain('2026-12-03')
  })

  it('handles a flat series and refuses a single point', () => {
    const flat = lineChartSvg([pt('2026-12-01', 160), pt('2026-12-02', 160)], 800, 400)
    expect(flat).not.toMatch(/NaN|Infinity/)
    expect(lineChartSvg([pt('2026-12-01', 160)], 800, 400)).toBe('')
  })
})

describe('timing and captions', () => {
  it('parses ffmpeg durations', () => {
    expect(parseDuration('  Duration: 00:01:02.50, start: 0.000000')).toBe(62.5)
    expect(parseDuration('nothing here')).toBeNull()
  })

  it('estimates speaking time with a floor', () => {
    expect(estimateSeconds('Hello there')).toBe(3)
    expect(estimateSeconds('word '.repeat(52))).toBeCloseTo(20, 0)
  })

  it('splits captions into short cues covering the whole narration', () => {
    const text = Array.from({ length: 30 }, (_, i) => `w${i}`).join(' ')
    const chunks = splitCaption(text, 12)
    expect(chunks).toHaveLength(3)
    expect(chunks.join(' ')).toBe(text)
    const cues = cuesForScene(text, 10, 6)
    expect(cues[0].start).toBe(10)
    expect(cues[cues.length - 1].end).toBeCloseTo(16, 5)
  })

  it('writes valid SRT timestamps', () => {
    const srt = buildSrt([{ start: 0, end: 1.5, text: 'Hello' }, { start: 61.25, end: 3725, text: 'World' }])
    expect(srt).toContain('1\n00:00:00,000 --> 00:00:01,500\nHello')
    expect(srt).toContain('2\n00:01:01,250 --> 01:02:05,000\nWorld')
  })
})

describe('validateScene', () => {
  const scene = (over: Partial<Scene> = {}): Scene => ({ visual: 'text', headline: 'A headline', narration: 'A calm sentence about the rate.', ...over })
  const good = [scene({ visual: 'title' }), scene(), scene({ visual: 'stat', stat: { value: '161.49', label: 'USD, NBE' }, narration: 'The weighted average was 161.49.' })]
  const allowed = ['The NBE weighted average was 161.49 on 2026-12-11.']

  it('accepts a script whose figures are in the article', () => {
    expect(validateScene(good, allowed, false).publishable).toBe(true)
  })

  it('flags numbers that are not in the article', () => {
    const bad = [...good.slice(0, 2), scene({ narration: 'The rate will reach 175.5 soon.' })]
    const v = validateScene(bad, allowed, false)
    expect(v.untracedNumbers).toContain('175.5')
    expect(v.publishable).toBe(false)
  })

  it('checks structure: first scene, length, chart data and stat figure', () => {
    expect(validateScene([scene(), scene(), scene()], allowed, false).errors.join(' ')).toMatch(/title scene/)
    expect(validateScene(good.slice(0, 2), allowed, false).errors.join(' ')).toMatch(/at least 3/)
    expect(validateScene([...good, scene({ visual: 'chart' })], allowed, false).errors.join(' ')).toMatch(/chart data/)
    expect(validateScene([good[0], good[1], scene({ visual: 'stat' })], allowed, false).errors.join(' ')).toMatch(/without a figure/)
    expect(validateScene([good[0], good[1], scene({ narration: 'word '.repeat(60) })], allowed, false).errors.join(' ')).toMatch(/too long/)
  })
})

describe('slides', () => {
  const ctx = { format: 'landscape' as const, index: 1, total: 5 }

  it('escapes text so scripts cannot inject markup into slides', () => {
    expect(escapeHtml(`<img src=x onerror="a">&'`)).toBe('&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;')
    const html = sceneHtml({ visual: 'text', headline: '<b>x</b>', narration: '<script>1</script>' }, ctx)
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<b>x</b>')
  })

  it('uses the right canvas size for each format', () => {
    expect(sceneHtml({ visual: 'title', headline: 'Hello', narration: 'n' }, ctx)).toContain('width:1920px')
    expect(sceneHtml({ visual: 'title', headline: 'Hello', narration: 'n' }, { ...ctx, format: 'vertical' })).toContain('width:1080px')
    expect(thumbnailHtml('T')).toContain('width:1280px')
  })

  it('builds the closing slide from stored sources', () => {
    const html = sourcesHtml([{ title: 'NBE rates', url: 'https://x', source: 'National Bank of Ethiopia', publishedAt: '2026-12-11T00:00:00Z' }], 'Synthetic voice.', ctx)
    expect(html).toContain('National Bank of Ethiopia: NBE rates (2026-12-11)')
    expect(html).toContain('Synthetic voice.')
  })
})

describe('parseRange', () => {
  it('handles open, closed, suffix and invalid ranges', () => {
    expect(parseRange(null, 1000)).toBeNull()
    expect(parseRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 })
    expect(parseRange('bytes=900-', 1000)).toEqual({ start: 900, end: 999 })
    expect(parseRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 })
    expect(parseRange('bytes=0-5000', 1000)).toEqual({ start: 0, end: 999 })
    expect(parseRange('bytes=2000-3000', 1000)).toBe('invalid')
    expect(parseRange('bytes=-', 1000)).toBe('invalid')
    expect(parseRange('items=0-1', 1000)).toBe('invalid')
  })
})

describe('store and render guards', () => {
  const base = { id: 'video-abc123', status: 'script', updatedAt: new Date().toISOString() } as VideoRecord

  it('only accepts well-formed video ids', () => {
    expect(isValidVideoId('video-abc123x')).toBe(true)
    expect(isValidVideoId('../../etc/passwd')).toBe(false)
    expect(isValidVideoId('video-')).toBe(false)
  })

  it('blocks rendering approved or already-rendering videos', () => {
    expect(canStartRender({ ...base, status: 'approved' })).toMatch(/Approved/)
    expect(canStartRender({ ...base, status: 'rendering' })).toMatch(/already rendering/)
    expect(canStartRender({ ...base, status: 'rendering', updatedAt: new Date(Date.now() - 3600e3).toISOString() })).toBeNull()
    expect(canStartRender(base)).toBeNull()
  })
})
