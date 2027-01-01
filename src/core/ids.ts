import type { Id } from '@/contracts'

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

/** A random id that is unique enough for one project. */
export function newId(): Id {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join('')
}
