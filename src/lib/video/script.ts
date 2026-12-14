import { z } from 'zod'
import type { AIProvider } from '@/lib/ai/provider'
import { findUntracedNumbers } from '@/lib/article-validation'
import type { Draft } from '@/lib/drafts'
import { newVideoId, type Scene, type VideoFormat, type VideoRecord } from '@/lib/video/store'
import type { SeriesPoint } from '@/lib/rate-data'

export const SceneSchema = z.object({
  visual: z.enum(['title', 'text', 'stat', 'chart']),
  headline: z.string().trim().min(3).max(90),
  narration: z.string().trim().min(10).max(320),
  stat: z.object({ value: z.string().trim().min(1).max(20), label: z.string().trim().min(2).max(60) }).optional(),
})

export const GeneratedScriptSchema = z.object({
  title: z.string().trim().min(5).max(120),
  scenes: z.array(SceneSchema).min(4).max(9),
})

export const VIDEO_DISCLOSURE = 'Narration is a synthetic (AI) voice. Summary of published sources. Not financial advice.'

const MAX_WORDS_PER_SCENE = 55

const SYSTEM_PROMPT = `You write short narrated video scripts for an Ethiopian economy and finance website, based on ONE finished article.
Rules:
- Use ONLY facts and numbers that appear in the article. Never add figures, dates, causes or names.
- Copy numbers exactly as written in the article. Use plain ASCII hyphens.
- Keep official National Bank of Ethiopia rates and reported parallel-market rates clearly separate, and attribute reports to their source.
- No predictions, no advice, no urging anyone to act.
- 5 to 7 scenes. The first scene has visual "title". Other scenes use "text" (a headline plus narration), "stat" (one key figure: give stat.value exactly as in the article and a short stat.label) or "chart" (only if the instructions say a chart is available, and then at most one).
- headline: at most 12 words. narration: 1 to 3 short sentences, spoken aloud, at most 40 words.
- Do not add a sources or closing scene; one is added automatically.
Respond with JSON: {"title": string, "scenes": [{"visual": "title"|"text"|"stat"|"chart", "headline": string, "narration": string, "stat"?: {"value": string, "label": string}}]}.`

export function buildScriptPrompt(draft: Draft, chart?: { code: string; days: number }): string {
  const chartLine = chart
    ? `A chart of the NBE ${chart.code}/ETB rate over ${chart.days} days IS available: include exactly one "chart" scene.`
    : 'No chart is available: do not use a "chart" scene.'
  return `${chartLine}\n\nARTICLE TITLE: ${draft.title}\n\nARTICLE:\n${draft.body}`
}

export type ScriptValidation = { errors: string[]; untracedNumbers: string[]; publishable: boolean }

// Everything spoken or shown must trace to the article, as for written drafts.
export function validateScene(scenes: Scene[], allowedTexts: string[], hasChart: boolean): ScriptValidation {
  const errors: string[] = []
  if (scenes.length < 3) errors.push('A video needs at least 3 scenes.')
  if (scenes[0] && scenes[0].visual !== 'title') errors.push('The first scene must be a title scene.')
  const charts = scenes.filter((s) => s.visual === 'chart').length
  if (charts > 1) errors.push('Use at most one chart scene.')
  if (charts > 0 && !hasChart) errors.push('A chart scene needs chart data.')
  scenes.forEach((s, i) => {
    if (s.narration.trim().split(/\s+/).length > MAX_WORDS_PER_SCENE) errors.push(`Scene ${i + 1} narration is too long.`)
    if (s.visual === 'stat' && !s.stat) errors.push(`Scene ${i + 1} is a stat scene without a figure.`)
  })

  const shown = scenes.map((s) => `${s.headline}\n${s.narration}\n${s.stat ? `${s.stat.value} ${s.stat.label}` : ''}`).join('\n')
  const untracedNumbers = findUntracedNumbers(shown, allowedTexts)
  if (untracedNumbers.length) {
    errors.push(`Numbers not found in the article or its sources: ${untracedNumbers.join(', ')}.`)
  }
  return { errors, untracedNumbers, publishable: errors.length === 0 }
}

export function validationForVideo(v: Pick<VideoRecord, 'scenes' | 'allowedTexts' | 'chart'>): ScriptValidation {
  return validateScene(v.scenes, v.allowedTexts, !!v.chart)
}

export async function generateVideoScript(
  draft: Draft,
  provider: AIProvider,
  options: { format: VideoFormat; chart?: { code: string; days: number; points: SeriesPoint[]; sourceName: string; observedAt: string } }
): Promise<VideoRecord> {
  const generated = await provider.generateJSON({
    system: SYSTEM_PROMPT,
    user: buildScriptPrompt(draft, options.chart),
    schema: GeneratedScriptSchema,
    maxTokens: 4000,
  })
  const now = new Date().toISOString()
  return {
    id: newVideoId(),
    draftId: draft.id,
    title: generated.title,
    status: 'script',
    format: options.format,
    scenes: generated.scenes,
    sources: draft.sources,
    allowedTexts: [draft.title, draft.excerpt, draft.body, ...draft.sourceTexts],
    chart: options.chart,
    provider: { name: provider.name, model: provider.model },
    createdAt: now,
    updatedAt: now,
  }
}
