import { execFile } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { promisify } from 'util'

const run = promisify(execFile)

export interface TTS {
  name: string
  voice?: string
  synth(text: string, outFile: string): Promise<void>
}

const VOICE_RE = /^[A-Za-z][A-Za-z .()-]{0,39}$/

async function hasSay(): Promise<boolean> {
  if (process.platform !== 'darwin') return false
  try {
    await run('which', ['say'])
    return true
  } catch {
    return false
  }
}

// Free, local text-to-speech only. Without it the video is silent with on-screen captions.
export async function getTTS(): Promise<TTS | null> {
  const wanted = (process.env.TTS_PROVIDER || 'auto').toLowerCase()
  if (wanted === 'none') return null
  if ((wanted === 'auto' || wanted === 'say') && (await hasSay())) {
    const voice = VOICE_RE.test(process.env.TTS_VOICE ?? '') ? process.env.TTS_VOICE! : 'Samantha'
    return {
      name: 'macos-say',
      voice,
      async synth(text, outFile) {
        // The text goes through a file so it can never be read as a command-line option.
        const tmp = path.join(os.tmpdir(), `tts-${process.pid}-${Date.now()}.txt`)
        fs.writeFileSync(tmp, text)
        try {
          await run('say', ['-v', voice, '-r', '170', '-o', outFile, '-f', tmp])
        } finally {
          fs.rmSync(tmp, { force: true })
        }
      },
    }
  }
  return null
}
