const API = import.meta.env.VITE_API_URL ?? ''

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const headers = new Headers(init?.headers)
  const token = localStorage.getItem('nx_token')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init?.json !== undefined) headers.set('Content-Type', 'application/json')

  const res = await fetch(`${API}${path}`, {
    ...init,
    headers,
    credentials: 'include',
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  })

  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(data.error ?? `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

export function wsUrl(conversationId: string): string {
  const base =
    import.meta.env.VITE_WS_URL ??
    (import.meta.env.DEV
      ? 'ws://localhost:8787'
      : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`)
  const token = localStorage.getItem('nx_token')
  const q = token ? `?token=${encodeURIComponent(token)}` : ''
  return `${base}/api/ws/${conversationId}${q}`
}

export function fileUrl(id: string): string {
  const token = localStorage.getItem('nx_token')
  return `${API}/api/files/${id}${token ? `?token=${encodeURIComponent(token)}` : ''}`
}

/** Resolve avatar: path /api/files/:id → URL dengan token, sisanya pakai apa adanya */
export function resolveAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null
  if (url.startsWith('/api/files/')) {
    const id = url.replace(/^\/api\/files\//, '').split('?')[0]
    return fileUrl(id)
  }
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url
  }
  return url
}
