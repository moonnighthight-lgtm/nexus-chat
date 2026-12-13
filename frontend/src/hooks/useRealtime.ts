import { useEffect, useRef } from 'react'
import { wsUrl } from '@/lib/api'
import { useChat } from '@/stores/chat'
import { useCall } from '@/stores/call'

/** Satu koneksi WebSocket global, dikirim per conversation aktif + fallback global room. */
export function useRealtime() {
  const socketRef = useRef<WebSocket | null>(null)
  const handleEvent = useChat((s) => s.handleEvent)
  const handleCall = useCall((s) => s.handleSignal)

  useEffect(() => {
    let closed = false
    let ws: WebSocket | null = null
    let retry = 0

    function connect() {
      if (closed) return
      ws = new WebSocket(wsUrl('global'))
      socketRef.current = ws

      ws.onopen = () => {
        retry = 0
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
    const sock = socketRef.current

    // keepalive
    const iv = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }))
    }, 25000)

    return () => {
      closed = true
      clearInterval(iv)
      sock?.close()
      ws?.close()
    }
  }, [handleEvent, handleCall])

  return socketRef
}
