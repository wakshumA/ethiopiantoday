import type { SourceRef } from '@/lib/article-validation'
import { lineChartSvg } from '@/lib/video/chart'
import type { Scene, VideoFormat, VideoRecord } from '@/lib/video/store'

export const SIZES: Record<VideoFormat | 'thumbnail', { width: number; height: number }> = {
  landscape: { width: 1920, height: 1080 },
  vertical: { width: 1080, height: 1920 },
  thumbnail: { width: 1280, height: 720 },
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

const BRAND = 'Ethiopian Today'

const CSS = (w: number, h: number, vertical: boolean) => `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${w}px;height:${h}px;overflow:hidden}
body{font-family:'Helvetica Neue','Inter','Kefa','Noto Sans Ethiopic',system-ui,sans-serif;color:#fff;
 background:linear-gradient(135deg,#0b1d3a 0%,#14407a 60%,#1b5aa8 100%);display:flex;flex-direction:column;padding:${vertical ? 90 : 80}px}
.top{display:flex;justify-content:space-between;font-size:${vertical ? 30 : 28}px;letter-spacing:.06em;text-transform:uppercase;color:rgba(255,255,255,.7)}
.main{flex:1;display:flex;flex-direction:column;justify-content:center;gap:${vertical ? 50 : 36}px;min-height:0}
h1{font-size:${vertical ? 96 : 88}px;line-height:1.1;font-weight:800}
h2{font-size:${vertical ? 76 : 68}px;line-height:1.15;font-weight:800}
.accent{color:#f2c94c}
.stat{font-size:${vertical ? 220 : 200}px;font-weight:800;color:#f2c94c;line-height:1}
.label{font-size:${vertical ? 52 : 48}px;color:rgba(255,255,255,.9)}
.chart{flex:1;min-height:0;display:flex;align-items:center;justify-content:center}
.note{font-size:${vertical ? 30 : 26}px;color:rgba(255,255,255,.7)}
.caption{background:rgba(0,0,0,.55);border-radius:20px;padding:${vertical ? 36 : 28}px ${vertical ? 40 : 36}px;font-size:${vertical ? 44 : 40}px;line-height:1.35;margin-top:30px}
ol{font-size:${vertical ? 36 : 32}px;line-height:1.5;padding-left:1.4em}
`

function page(w: number, h: number, vertical: boolean, top: string, main: string, caption: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS(w, h, vertical)}</style></head><body>` +
    `<div class="top"><span>${escapeHtml(BRAND)}</span><span>${escapeHtml(top)}</span></div>` +
    `<div class="main">${main}</div>` +
    (caption ? `<div class="caption">${escapeHtml(caption)}</div>` : '') +
    `</body></html>`
}

export type SlideContext = { format: VideoFormat; index: number; total: number; chart?: VideoRecord['chart'] }

export function sceneHtml(scene: Scene, ctx: SlideContext): string {
  const { width, height } = SIZES[ctx.format]
  const vertical = ctx.format === 'vertical'
  const top = `${ctx.index + 1} / ${ctx.total}`
  const caption = scene.narration

  if (scene.visual === 'title') {
    return page(width, height, vertical, top, `<h1>${escapeHtml(scene.headline)}</h1>`, caption)
  }
  if (scene.visual === 'stat' && scene.stat) {
    return page(
      width, height, vertical, top,
      `<h2>${escapeHtml(scene.headline)}</h2><div class="stat">${escapeHtml(scene.stat.value)}</div><div class="label">${escapeHtml(scene.stat.label)}</div>`,
      caption
    )
  }
  if (scene.visual === 'chart' && ctx.chart) {
    const cw = width - (vertical ? 180 : 160)
    const ch = vertical ? 760 : 470
    return page(
      width, height, vertical, top,
      `<h2>${escapeHtml(scene.headline)}</h2><div class="chart">${lineChartSvg(ctx.chart.points, cw, ch)}</div>` +
        `<div class="note">${escapeHtml(`${ctx.chart.code}/ETB weighted average. Source: ${ctx.chart.sourceName}, published rates to ${ctx.chart.observedAt}.`)}</div>`,
      caption
    )
  }
  return page(width, height, vertical, top, `<h2>${escapeHtml(scene.headline)}</h2>`, caption)
}

// The closing slide is built from stored sources, not from model output.
export function sourcesHtml(sources: SourceRef[], disclosure: string, ctx: SlideContext): string {
  const { width, height } = SIZES[ctx.format]
  const list = sources
    .map((s) => `<li>${escapeHtml(s.source)}: ${escapeHtml(s.title)} (${escapeHtml(s.publishedAt.slice(0, 10))})</li>`)
    .join('')
  return page(width, height, ctx.format === 'vertical', `${ctx.index + 1} / ${ctx.total}`, `<h2>Sources</h2><ol>${list}</ol>`, disclosure)
}

export function thumbnailHtml(title: string): string {
  const { width, height } = SIZES.thumbnail
  return page(width, height, false, 'Economy', `<h1 class="accent" style="font-size:78px">${escapeHtml(title)}</h1>`, '')
}
