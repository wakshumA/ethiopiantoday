// Web Crypto only, so this runs in both the Edge middleware and Node route handlers.
export const ADMIN_COOKIE = 'admin_session'
export const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60

const encoder = new TextEncoder()

function toBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(data)))
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

// Hashing both sides first makes the comparison length-independent.
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([hmac('safe-equal', a), hmac('safe-equal', b)])
  return bytesEqual(ha, hb)
}

export function isValidSessionSecret(secret: string | undefined): secret is string {
  return !!secret && secret.length >= 32
}

export async function createSessionToken(secret: string, nowMs = Date.now()): Promise<string> {
  const exp = Math.floor(nowMs / 1000) + ADMIN_SESSION_TTL_SECONDS
  const sig = toBase64Url(await hmac(secret, `admin:${exp}`))
  return `${exp}.${sig}`
}

export async function verifySessionToken(
  token: string | undefined,
  secret: string | undefined,
  nowMs = Date.now()
): Promise<boolean> {
  if (!token || !isValidSessionSecret(secret)) return false
  const [expStr, sig, ...rest] = token.split('.')
  if (!expStr || !sig || rest.length > 0 || !/^\d+$/.test(expStr)) return false
  if (Number(expStr) <= Math.floor(nowMs / 1000)) return false
  const expected = toBase64Url(await hmac(secret, `admin:${expStr}`))
  return safeEqual(sig, expected)
}
