import { useEffect, useRef } from 'react'
import { wsUrl } from '@/lib/api'
import { useChat } from '@/stores/chat'
import { useCall, attachSocket } from '@/stores/call'

/**
 * WebSocket ke room conversation aktif.
 * - attachSocket → signal/call WebRTC terkirim
 * - join room saat open agar broadcast DO sampai
 */
export function useRealtime() {
  const socketRef = useRef<WebSocket | null>(null)
  const activeId = useChat((s) => s.activeId)
  const handleEvent = useChat((s) => s.handleEvent)
  const handleCall = useCall((s) => s.handleSignal)

  useEffect(() => {
    let closed = false
    let ws: WebSocket | null = null
    let retry = 0
    const room = activeId || 'global'

    function connect() {
      if (closed) return
      ws = new WebSocket(wsUrl(room))
      socketRef.current = ws

      ws.onopen = () => {
        retry = 0
        attachSocket(ws)
        if (activeId) {
          ws?.send(JSON.stringify({ type: 'join', conversationId: activeId }))
        }
      }

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as {
            type: string
            [k: string]: unknown
          }
          if (data.type === 'pong') return

          // Chat events (pesan, reaksi, typing, dll.)
          if (
            data.type === 'message' ||
            data.type === 'message_updated' ||
            data.type === 'message_deleted' ||
            data.type === 'reaction' ||
            data.type === 'typing' ||
            data.type === 'presence'
          ) {
            handleEvent(data)
          }

          // WebRTC / call
          if (data.type === 'signal' || data.type === 'call') {
            handleCall(data as never)
          }
        } catch {
          // ignore malformed
        }
      }

      ws.onclose = () => {
        if (socketRef.current === ws) {
          attachSocket(null)
          socketRef.current = null
        }
        if (!closed) {
          retry++
          setTimeout(connect, Math.min(1000 * 2 ** retry, 15000))
        }
      }

      ws.onerror = () => {
        // onclose will retry
      }
    }

    connect()

    const iv = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }))
      }
    }, 25000)

    return () => {
      closed = true
      clearInterval(iv)
      if (ws && activeId) {
        try {
          ws.send(JSON.stringify({ type: 'leave', conversationId: activeId }))
        } catch {
          // ignore
        }
      }
      try {
        ws?.close()
      } catch {
        // ignore
      }
      if (socketRef.current === ws) {
        attachSocket(null)
        socketRef.current = null
      }
    }
  }, [activeId, handleEvent, handleCall])

  return socketRef
}
