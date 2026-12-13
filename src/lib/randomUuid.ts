/**
 * A random (version 4) UUID. `crypto.randomUUID` exists only in a secure
 * context (https, or localhost), and the app is also opened over plain http
 * from other devices on a home network (Lior, 13 Dec 2026: storing a wiki
 * picture from a phone failed with "crypto.randomUUID is not a function"), so
 * this builds one from `crypto.getRandomValues`, which works everywhere.
 */
export function randomUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
