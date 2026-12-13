/** Presence Durable Object — melacak user online per Worker. */
export class Presence implements DurableObject {
  private online = new Map<string, Set<WebSocket>>() // userId -> sockets

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)

    if (request.headers.get('Upgrade') === 'websocket') {
      const userId = url.searchParams.get('userId') ?? 'anon'
      const pair = new WebSocketPair()
      this.handle(pair[1], userId)
      return new Response(null, { status: 101, webSocket: pair[0] })
    }

    if (url.pathname === '/presence') {
      const { userId, status } = (await request.json()) as { userId: string; status: string }
      if (status === 'offline') this.online.delete(userId)
      return new Response('ok')
    }

    return new Response('Not found', { status: 404 })
  }

  private handle(ws: WebSocket, userId: string) {
    ws.accept()
    const set = this.online.get(userId) ?? new Set<WebSocket>()
    set.add(ws)
    this.online.set(userId, set)

    ws.addEventListener('close', () => {
      const s = this.online.get(userId)
      s?.delete(ws)
      if (s && !s.size) this.online.delete(userId)
    })
  }

  isOnline(userId: string): boolean {
    return this.online.has(userId)
  }
}
