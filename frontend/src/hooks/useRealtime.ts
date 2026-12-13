import { useEffect, useRef } from 'react'
import { wsUrl } from '@/lib/api'
import { useChat } from '@/stores/chat'
import { useCall } from '@/stores/call'

/**
 * Satu WebSocket ke room conversation yang sedang aktif.
 * Saat activeId berubah, reconnect ke room baru agar broadcast DO sampai.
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
        // pastikan server join room yang benar
        if (activeId) {
          ws?.send(JSON.stringify({ type: 'join', conversationId: activeId }))
        }
      }
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as { type: string; [k: string]: unknown }
          if (data.type === 'pong') return
          handleEvent(data)
          if (data.type === 'signal' || data.type === 'call') {
            handleCall(data as never)
          }
        } catch {
          // ignore
        }
      }
      ws.onclose = () => {
        if (!closed) {
          retry++
          setTimeout(connect, Math.min(1000 * 2 ** retry, 15000))
        }
      }
    }

    connect()

    const iv = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }))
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
      ws?.close()
      socketRef.current = null
    }
  }, [activeId, handleEvent, handleCall])

  return socketRef
}
