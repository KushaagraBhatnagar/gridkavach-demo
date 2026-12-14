import nacl from 'tweetnacl'

export type KeyPair = { publicKey: Uint8Array; secretKey: Uint8Array }

const enc = new TextEncoder()

/** Deterministic JSON: object keys sorted, so the same payload always signs to the same bytes. */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  const obj = value as Record<string, unknown>
  return (
    '{' +
    Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ':' + canonical(obj[k]))
      .join(',') +
    '}'
  )
}

export const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

export const fromHex = (hex: string) =>
  new Uint8Array((hex.match(/.{1,2}/g) ?? []).map((b) => parseInt(b, 16)))

export const newKeyPair = (): KeyPair => nacl.sign.keyPair()

/** Ed25519 detached signature over the canonical payload. */
export function sign(payload: unknown, kp: KeyPair): string {
  return toHex(nacl.sign.detached(enc.encode(canonical(payload)), kp.secretKey))
}

export function verify(payload: unknown, sigHex: string | undefined, publicKey: Uint8Array): boolean {
  if (!sigHex || sigHex.length !== 128) return false
  try {
    return nacl.sign.detached.verify(enc.encode(canonical(payload)), fromHex(sigHex), publicKey)
  } catch {
    return false
  }
}

export const randomNonce = () => toHex(nacl.randomBytes(8))

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(text))
  return toHex(new Uint8Array(digest))
}

export const short = (hex: string, head = 8) => (hex.length > head + 4 ? `${hex.slice(0, head)}…${hex.slice(-4)}` : hex)

export const fingerprint = (pk: Uint8Array) => short(toHex(pk), 10)
