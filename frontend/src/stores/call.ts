import { create } from 'zustand'

type CallAction = 'ringing' | 'accept' | 'decline' | 'end'
type SignalKind = 'offer' | 'answer' | 'candidate' | 'end'

type SignalPayload = {
  kind: SignalKind
  sdp?: string
  candidate?: RTCIceCandidateInit
  from?: string
}

type CallPayload = {
  action: CallAction
  callId: string
  video: boolean
  from?: string
}

export type CallState = {
  callId: string | null
  conversationId: string | null
  video: boolean
  /** outgoing = kita yang menelepon; incoming = kita diterangi */
  direction: 'idle' | 'outgoing' | 'incoming'
  status: 'idle' | 'ringing' | 'connecting' | 'active'
  peerStream: MediaStream | null
  localStream: MediaStream | null
  micMuted: boolean
  camOff: boolean
  screenSharing: boolean
  remoteName: string | null
  startCall: (conversationId: string, video: boolean, stream: MediaStream) => Promise<void>
  accept: () => Promise<void>
  decline: () => void
  end: () => void
  toggleMic: () => void
  toggleCam: () => Promise<void>
  toggleScreen: () => Promise<void>
  handleSignal: (data: {
    type: string
    payload?: SignalPayload
    call?: CallPayload
    conversationId?: string
  }) => void
}

let pc: RTCPeerConnection | null = null
let ws: WebSocket | null = null
let localStream: MediaStream | null = null
let screenStream: MediaStream | null = null
/** ICE yang datang sebelum remoteDescription siap */
const pendingCandidates: RTCIceCandidateInit[] = []
let makingOffer = false

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

function sendWs(msg: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg))
  } else {
    console.warn('[call] WebSocket belum siap, signal tertunda', msg)
  }
}

function cleanupPc() {
  try {
    pc?.getSenders().forEach((s) => {
      try {
        s.track?.stop()
      } catch {
        /* ignore */
      }
    })
    pc?.close()
  } catch {
    /* ignore */
  }
  pc = null
  pendingCandidates.length = 0
  makingOffer = false
}

function stopLocal() {
  localStream?.getTracks().forEach((t) => t.stop())
  localStream = null
  screenStream?.getTracks().forEach((t) => t.stop())
  screenStream = null
}

function createPeer(onRemote: (stream: MediaStream) => void): RTCPeerConnection {
  cleanupPc()
  const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS })
  pc = peer

  peer.ontrack = (e) => {
    const stream = e.streams[0] ?? new MediaStream([e.track])
    onRemote(stream)
  }

  peer.onconnectionstatechange = () => {
    const st = peer.connectionState
    if (st === 'connected') {
      useCall.setState({ status: 'active' })
    }
    if (st === 'failed' || st === 'closed' || st === 'disconnected') {
      // biarkan UI; user bisa end manual
    }
  }

  peer.onicecandidate = (e) => {
    const { conversationId } = useCall.getState()
    if (!e.candidate || !conversationId) return
    sendWs({
      type: 'signal',
      conversationId,
      payload: {
        kind: 'candidate',
        candidate: e.candidate.toJSON(),
        from: 'peer',
      } satisfies SignalPayload,
    })
  }

  return peer
}

async function flushCandidates() {
  if (!pc?.remoteDescription) return
  while (pendingCandidates.length) {
    const c = pendingCandidates.shift()
    if (c) {
      try {
        await pc.addIceCandidate(c)
      } catch {
        /* ignore */
      }
    }
  }
}

export const useCall = create<CallState>((set, get) => ({
  callId: null,
  conversationId: null,
  video: false,
  direction: 'idle',
  status: 'idle',
  peerStream: null,
  localStream: null,
  micMuted: false,
  camOff: false,
  screenSharing: false,
  remoteName: null,

  async startCall(conversationId, video, stream) {
    // Hentikan panggilan lama jika ada
    if (get().status !== 'idle') get().end()

    localStream = stream
    const callId = crypto.randomUUID()
    set({
      conversationId,
      video,
      callId,
      direction: 'outgoing',
      status: 'ringing',
      localStream: stream,
      peerStream: null,
      micMuted: false,
      camOff: false,
      screenSharing: false,
    })

    // Beritahu lawan: sedang berdering
    sendWs({
      type: 'call',
      conversationId,
      call: { action: 'ringing', callId, video } satisfies CallPayload,
    })

    // Caller siapkan PC + offer segera (callee jawab setelah accept)
    const peer = createPeer((remote) => set({ peerStream: remote, status: 'active' }))
    stream.getTracks().forEach((t) => peer.addTrack(t, stream))

    try {
      makingOffer = true
      const offer = await peer.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: video,
      })
      await peer.setLocalDescription(offer)
      sendWs({
        type: 'signal',
        conversationId,
        payload: {
          kind: 'offer',
          sdp: offer.sdp,
          from: 'caller',
        } satisfies SignalPayload,
      })
      set({ status: 'connecting' })
    } catch (err) {
      console.error('[call] createOffer failed', err)
      get().end()
    } finally {
      makingOffer = false
    }
  },

  async accept() {
    const { conversationId, callId, video, direction } = get()
    if (!conversationId || !callId || direction !== 'incoming') return

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video,
      })
      localStream = stream
      set({ localStream: stream, status: 'connecting', micMuted: false, camOff: false })

      const peer =
        pc ??
        createPeer((remote) => set({ peerStream: remote, status: 'active' }))

      // Pastikan track lokal terpasang
      const senders = peer.getSenders()
      for (const track of stream.getTracks()) {
        const existing = senders.find((s) => s.track?.kind === track.kind)
        if (existing) {
          await existing.replaceTrack(track)
        } else {
          peer.addTrack(track, stream)
        }
      }

      sendWs({
        type: 'call',
        conversationId,
        call: { action: 'accept', callId, video } satisfies CallPayload,
      })

      // Jika offer sudah disimpan di pc.remoteDescription, buat answer
      if (pc?.remoteDescription?.type === 'offer') {
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        sendWs({
          type: 'signal',
          conversationId,
          payload: {
            kind: 'answer',
            sdp: answer.sdp,
            from: 'callee',
          } satisfies SignalPayload,
        })
        await flushCandidates()
        set({ status: 'active' })
      }
    } catch (err) {
      console.error('[call] accept failed', err)
      alert('Tidak bisa mengakses kamera/mikrofon')
      get().decline()
    }
  },

  decline() {
    const { conversationId, callId, video } = get()
    if (conversationId && callId) {
      sendWs({
        type: 'call',
        conversationId,
        call: { action: 'decline', callId, video } satisfies CallPayload,
      })
    }
    cleanupPc()
    stopLocal()
    set({
      status: 'idle',
      direction: 'idle',
      peerStream: null,
      localStream: null,
      callId: null,
      conversationId: null,
      micMuted: false,
      camOff: false,
      screenSharing: false,
      remoteName: null,
    })
  },

  end() {
    const { conversationId, callId, video, status } = get()
    if (status !== 'idle' && conversationId && callId) {
      sendWs({
        type: 'call',
        conversationId,
        call: { action: 'end', callId, video } satisfies CallPayload,
      })
      sendWs({
        type: 'signal',
        conversationId,
        payload: { kind: 'end', from: 'local' } satisfies SignalPayload,
      })
    }
    cleanupPc()
    stopLocal()
    set({
      status: 'idle',
      direction: 'idle',
      peerStream: null,
      localStream: null,
      callId: null,
      conversationId: null,
      micMuted: false,
      camOff: false,
      screenSharing: false,
      remoteName: null,
    })
  },

  toggleMic() {
    if (!localStream) return
    const track = localStream.getAudioTracks()[0]
    if (!track) return
    track.enabled = !track.enabled
    set({ micMuted: !track.enabled })
  },

  async toggleCam() {
    if (!localStream) return
    const track = localStream.getVideoTracks()[0]
    if (track) {
      track.enabled = !track.enabled
      set({ camOff: !track.enabled })
      return
    }
    // Belum ada video track — coba tambah
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: true })
      const vTrack = cam.getVideoTracks()[0]
      if (!vTrack || !pc) return
      localStream.addTrack(vTrack)
      pc.addTrack(vTrack, localStream)
      set({ localStream, camOff: false, video: true })
    } catch {
      /* user deny */
    }
  },

  async toggleScreen() {
    const { conversationId, screenSharing } = get()
    if (!conversationId || !pc) return

    try {
      if (!screenSharing) {
        const screen = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        })
        screenStream = screen
        const track = screen.getVideoTracks()[0]
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video')
        if (sender) await sender.replaceTrack(track)
        else pc.addTrack(track, screen)

        track.onended = () => {
          void get().toggleScreen()
        }
        set({ screenSharing: true })
      } else {
        screenStream?.getTracks().forEach((t) => t.stop())
        screenStream = null
        let camTrack = localStream?.getVideoTracks()[0]
        if (!camTrack) {
          try {
            const cam = await navigator.mediaDevices.getUserMedia({ video: true })
            camTrack = cam.getVideoTracks()[0]
            localStream?.addTrack(camTrack)
          } catch {
            set({ screenSharing: false })
            return
          }
        }
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video')
        if (sender && camTrack) await sender.replaceTrack(camTrack)
        set({ screenSharing: false })
      }
    } catch {
      // user batal share
    }
  },

  handleSignal(data) {
    const state = get()

    // —— Call control ——
    if (data.type === 'call' && data.call) {
      const call = data.call
      const convId = data.conversationId ?? state.conversationId

      if (call.action === 'ringing' && state.status === 'idle') {
        set({
          conversationId: convId ?? null,
          callId: call.callId,
          video: call.video,
          direction: 'incoming',
          status: 'ringing',
          peerStream: null,
        })
        // Siapkan PC kosong; offer akan menyusul via signal
        createPeer((remote) => set({ peerStream: remote, status: 'active' }))
        return
      }

      if (call.action === 'accept' && state.direction === 'outgoing') {
        set({ status: 'connecting' })
        return
      }

      if (
        (call.action === 'decline' || call.action === 'end') &&
        call.callId === state.callId
      ) {
        cleanupPc()
        stopLocal()
        set({
          status: 'idle',
          direction: 'idle',
          peerStream: null,
          localStream: null,
          callId: null,
          conversationId: null,
          micMuted: false,
          camOff: false,
          screenSharing: false,
        })
      }
      return
    }

    // —— SDP / ICE ——
    if (data.type === 'signal' && data.payload) {
      const payload = data.payload
      const convId = data.conversationId ?? state.conversationId

      if (payload.kind === 'end') {
        if (state.status !== 'idle') {
          cleanupPc()
          stopLocal()
          set({
            status: 'idle',
            direction: 'idle',
            peerStream: null,
            localStream: null,
            callId: null,
            conversationId: null,
          })
        }
        return
      }

      if (!pc) {
        createPeer((remote) => set({ peerStream: remote, status: 'active' }))
      }
      if (!pc) return

      if (payload.kind === 'offer' && payload.sdp) {
        void (async () => {
          try {
            // Glare: kalau kita sedang membuat offer, biarkan polite peer
            if (makingOffer) return
            await pc!.setRemoteDescription({ type: 'offer', sdp: payload.sdp })
            await flushCandidates()

            // Kalau sudah accept (localStream ada), langsung jawab
            if (get().localStream || get().status === 'connecting' || get().status === 'active') {
              const answer = await pc!.createAnswer()
              await pc!.setLocalDescription(answer)
              sendWs({
                type: 'signal',
                conversationId: convId,
                payload: {
                  kind: 'answer',
                  sdp: answer.sdp,
                  from: 'callee',
                } satisfies SignalPayload,
              })
              set({ status: 'active' })
            }
            // Jika masih ringing, answer dibuat di accept()
          } catch (err) {
            console.error('[call] handle offer', err)
          }
        })()
        return
      }

      if (payload.kind === 'answer' && payload.sdp) {
        void (async () => {
          try {
            if (pc!.signalingState === 'have-local-offer') {
              await pc!.setRemoteDescription({ type: 'answer', sdp: payload.sdp })
              await flushCandidates()
              set({ status: 'active' })
            }
          } catch (err) {
            console.error('[call] handle answer', err)
          }
        })()
        return
      }

      if (payload.kind === 'candidate' && payload.candidate) {
        void (async () => {
          try {
            if (!pc!.remoteDescription) {
              pendingCandidates.push(payload.candidate!)
            } else {
              await pc!.addIceCandidate(payload.candidate)
            }
          } catch {
            /* ignore */
          }
        })()
      }
    }
  },
}))

/** Wajib dipanggil dari useRealtime saat WebSocket open */
export function attachSocket(socket: WebSocket | null) {
  ws = socket
}
