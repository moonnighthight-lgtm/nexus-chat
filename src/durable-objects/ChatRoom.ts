import type { WSInbound } from '../types'

/**
 * ChatRoom Durable Object
 * - WebSocket real-time per conversation
 * - Broadcast pesan, typing, reaksi, signaling WebRTC
 */
export class ChatRoom implements DurableObject {
  private rooms = new Map<string, Set<WebSocket>>()

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const upgrade = request.headers.get('Upgrade') === 'websocket'

    if (upgrade) {
      const convId = url.searchParams.get('conversationId') ?? 'global'
      const pair = new WebSocketPair()
      this.handleSession(pair[1], convId)
      return new Response(null, { status: 101, webSocket: pair[0] })
    }

    if (url.pathname === '/broadcast') {
      const body = (await request.json()) as Record<string, unknown>
      const convId =
        (body.conversationId as string | undefined) ??
        ((body.message as { conversationId?: string } | undefined)?.conversationId as string | undefined)
      if (convId) this.broadcast(convId, JSON.stringify(body))
      return new Response('ok')
    }

    return new Response('Not found', { status: 404 })
  }

  private handleSession(ws: WebSocket, convId: string) {
    ws.accept()
    this.join(convId, ws)

    ws.addEventListener('message', (event) => {
      try {
        const data = JSON.parse(String(event.data)) as WSInbound
        switch (data.type) {
          case 'join':
            this.join(data.conversationId, ws)
            break
          case 'leave':
            this.leave(data.conversationId, ws)
            break
          case 'signal':
            this.broadcast(
              data.conversationId,
              JSON.stringify({ type: 'signal', conversationId: data.conversationId, payload: data.payload })
            )
            break
          case 'call':
            this.broadcast(
              data.conversationId,
              JSON.stringify({ type: 'call', conversationId: data.conversationId, call: data.call })
            )
            break
          case 'ping':
            ws.send(JSON.stringify({ type: 'pong' }))
            break
          default:
            break
        }
      } catch {
        // ignore malformed messages
      }
    })

    ws.addEventListener('close', () => {
      for (const [room, set] of this.rooms) {
        set.delete(ws)
        if (!set.size) this.rooms.delete(room)
      }
    })
  }

  private join(convId: string, ws: WebSocket) {
    const set = this.rooms.get(convId) ?? new Set<WebSocket>()
    set.add(ws)
    this.rooms.set(convId, set)
  }

  private leave(convId: string, ws: WebSocket) {
    this.rooms.get(convId)?.delete(ws)
  }

  private broadcast(convId: string, raw: string) {
    for (const client of this.rooms.get(convId) ?? []) {
      if (client.readyState === WebSocket.READY_STATE_OPEN) client.send(raw)
    }
  }
}
