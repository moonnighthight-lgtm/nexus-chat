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
  const base = import.meta.env.VITE_WS_URL ?? (import.meta.env.DEV ? 'ws://localhost:8787' : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`)
  return `${base}/api/ws/${conversationId}`
}

export function fileUrl(id: string): string {
  const token = localStorage.getItem('nx_token')
  return `${API}/api/files/${id}${token ? `?token=${token}` : ''}`
}
