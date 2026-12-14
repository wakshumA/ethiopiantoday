import Groq from 'groq-sdk'
import OpenAI from 'openai'
import type { ZodType } from 'zod'

// The previous default, llama-3.3-70b-versatile, is no longer served to this account.
export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b'

export interface AIProvider {
  name: string
  model: string
  generateJSON<T>(args: { system: string; user: string; schema: ZodType<T>; maxTokens?: number }): Promise<T>
}

function parseJsonObject(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  if (start === -1 || end === -1) throw new Error('AI response did not contain JSON')
  return JSON.parse(trimmed.slice(start, end + 1))
}

function groqProvider(): AIProvider {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) throw new Error('GROQ_API_KEY is not set')
  const client = new Groq({ apiKey })
  const model = process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL
  return {
    name: 'groq',
    model,
    async generateJSON({ system, user, schema, maxTokens = 2000 }) {
      const res = await client.chat.completions.create({
        model,
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      })
      return schema.parse(parseJsonObject(res.choices[0]?.message?.content ?? ''))
    },
  }
}

function openaiProvider(): AIProvider {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY is not set')
  const client = new OpenAI({ apiKey })
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini'
  return {
    name: 'openai',
    model,
    async generateJSON({ system, user, schema, maxTokens = 2000 }) {
      const res = await client.chat.completions.create({
        model,
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      })
      return schema.parse(parseJsonObject(res.choices[0]?.message?.content ?? ''))
    },
  }
}

// Selected by AI_PROVIDER so no feature depends on a single vendor.
export function getAIProvider(): AIProvider {
  const name = (process.env.AI_PROVIDER || 'groq').toLowerCase()
  if (name === 'groq') return groqProvider()
  if (name === 'openai') return openaiProvider()
  throw new Error(`Unknown AI_PROVIDER "${name}". Use "groq" or "openai".`)
}
