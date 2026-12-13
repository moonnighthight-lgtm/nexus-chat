const ALLOWED_MIME = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
  'video/mp4', 'video/webm', 'video/quicktime',
  'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/mp4',
  'application/pdf', 'application/zip', 'application/json',
  'text/plain', 'text/markdown', 'text/csv',
])

export const MAX_FILE_SIZE = 50 * 1024 * 1024 // 50MB

export function isAllowedMime(mime: string): boolean {
  return ALLOWED_MIME.has(mime)
}

export function assertFileSize(size: number): void {
  if (!Number.isFinite(size) || size <= 0 || size > MAX_FILE_SIZE) {
    throw new Error('Ukuran file tidak valid (maks 50MB)')
  }
}

export function r2KeyFor(ownerId: string, name: string): string {
  const safe = name.replace(/[^\w.\-]+/g, '_').slice(0, 100)
  const hash = crypto.getRandomValues(new Uint8Array(4))
  const hex = [...hash].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${ownerId}/${Date.now()}-${hex}-${safe}`
}

/** Escape semua HTML untuk mencegah XSS pada konten pesan. */
export function sanitizeText(input: string, maxLen = 4000): string {
  return input
    .slice(0, maxLen)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;')
}

export function isEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254
}

export function isPasswordStrong(password: string): boolean {
  return password.length >= 8 && password.length <= 128
}

export function genUniqueId(existing: Set<string>): string {
  for (let i = 0; i < 50; i++) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0] % 10000
    const candidate = `#NX-${String(n).padStart(4, '0')}`
    if (!existing.has(candidate)) return candidate
  }
  throw new Error('Gagal membuat unique id')
}

export function uuid(): string {
  return crypto.randomUUID()
}
