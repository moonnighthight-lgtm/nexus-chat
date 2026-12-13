import { create } from 'zustand'

export type CallState = {
  callId: string | null
  conversationId: string | null
  video: boolean
  status: 'idle' | 'ringing' | 'connecting' | 'active'
  peerStream: MediaStream | null
  localStream: MediaStream | null
  micMuted: boolean
  camOff: boolean
  screenSharing: boolean
  startCall: (conversationId: string, video: boolean, stream: MediaStream) => void
  receiveOffer: (conversationId: string, callId: string, video: boolean, offerSdp: string) => Promise<void>
  accept: () => Promise<void>
  decline: () => void
  end: () => void
  toggleMic: () => void
  toggleCam: () => Promise<void>
  toggleScreen: () => Promise<void>
  handleSignal: (data: { type: string; payload?: unknown; call?: unknown; conversationId?: string }) => void
  sendSignal: (payload: unknown) => void
}

let pc: RTCPeerConnection | null = null
let ws: WebSocket | null = null
let localStream: MediaStream | null = null

function getPC(): RTCPeerConnection {
  if (!pc) {
    pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] })
  }
  return pc
}

function sendWs(msg: unknown) {
  ws?.send(JSON.stringify(msg))
}

export const useCall = create<CallState>((set, get) => ({
  callId: null,
  conversationId: null,
  video: false,
  status: 'idle',
  peerStream: null,
  localStream: null,
  micMuted: false,
  camOff: false,
  screenSharing: false,

  startCall(conversationId, video, stream) {
    localStream = stream
    const callId = crypto.randomUUID()
    set({ conversationId, video, callId, status: 'ringing', localStream: stream })
    sendWs({ type: 'call', conversationId, call: { action: 'ringing', callId, video } })
  },

  async receiveOffer(conversationId, callId, video, offerSdp) {
    set({ conversationId, callId, video, status: 'ringing' })
    void offerSdp
  },

  async accept() {
    const { conversationId, video, localStream: existing } = get()
    if (!conversationId) return
    const stream =
      existing ??
      (await navigator.mediaDevices.getUserMedia({ audio: true, video }))
    localStream = stream
    set({ status: 'connecting', localStream: stream })

    const peer = getPC()
    stream.getTracks().forEach((t) => peer.addTrack(t, stream))
    peer.ontrack = (e) => set({ peerStream: e.streams[0] })
    peer.onicecandidate = (e) => {
      if (e.candidate) {
        sendWs({
          type: 'signal',
          conversationId,
          payload: { kind: 'candidate', candidate: e.candidate.toJSON(), from: 'me' },
        })
      }
    }
    const offer = await peer.createOffer()
    await peer.setLocalDescription(offer)
    sendWs({ type: 'signal', conversationId, payload: { kind: 'offer', sdp: offer.sdp, from: 'me' } })
  },

  decline() {
    const { conversationId, callId } = get()
    if (conversationId && callId) {
      sendWs({ type: 'call', conversationId, call: { action: 'decline', callId, video: false } })
    }
    get().end()
  },

  end() {
    pc?.close()
    pc = null
    localStream?.getTracks().forEach((t) => t.stop())
    localStream = null
    const { conversationId, callId } = get()
    if (conversationId && callId) {
      sendWs({ type: 'call', conversationId, call: { action: 'end', callId, video: false } })
    }
    set({ status: 'idle', peerStream: null, localStream: null, callId: null, conversationId: null, micMuted: false, camOff: false, screenSharing: false })
  },

  toggleMic() {
    if (!localStream) return
    const enabled = localStream.getAudioTracks()[0]?.enabled
    if (localStream.getAudioTracks()[0]) localStream.getAudioTracks()[0].enabled = !enabled
    set({ micMuted: enabled })
  },

  async toggleCam() {
    if (!localStream) return
    const track = localStream.getVideoTracks()[0]
    if (track) {
      track.enabled = !track.enabled
      set({ camOff: !track.enabled })
    }
  },

  async toggleScreen() {
    const { conversationId } = get()
    if (!conversationId || !pc) return
    try {
      if (!get().screenSharing) {
        const screen = await navigator.mediaDevices.getDisplayMedia({ video: true })
        const track = screen.getVideoTracks()[0]
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video')
        if (sender) await sender.replaceTrack(track)
        track.onended = () => set({ screenSharing: false })
        set({ screenSharing: true })
      } else {
        const cam = await navigator.mediaDevices.getUserMedia({ video: true })
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video')
        if (sender) await sender.replaceTrack(cam.getVideoTracks()[0])
        set({ screenSharing: false })
      }
    } catch {
      // user cancelled
    }
  },

  handleSignal(data) {
    const state = get()
    if (data.type === 'call' && data.call) {
      const call = data.call as { action: string; callId: string; video: boolean }
      if (call.action === 'ringing' && state.status === 'idle') {
        set({ conversationId: data.conversationId ?? null, callId: call.callId, video: call.video, status: 'ringing' })
      }
      if (call.action === 'accept' && state.status === 'ringing') {
        set({ status: 'connecting' })
      }
      if (call.action === 'decline' || call.action === 'end') {
        if (call.callId === state.callId) {
          state.end()
        }
      }
    }
    if (data.type === 'signal' && data.payload) {
      const payload = data.payload as { kind: string; sdp?: string; candidate?: RTCIceCandidateInit }
      if (!pc) return
      if (payload.kind === 'answer' && payload.sdp) {
        void pc.setRemoteDescription({ type: 'answer', sdp: payload.sdp })
        set({ status: 'active' })
      }
      if (payload.kind === 'candidate' && payload.candidate) {
        void pc.addIceCandidate(payload.candidate).catch(() => undefined)
      }
      if (payload.kind === 'end') {
        state.end()
      }
    }
  },

  sendSignal(payload) {
    const { conversationId } = get()
    if (conversationId) sendWs({ type: 'signal', conversationId, payload })
  },
}))

export function attachSocket(socket: WebSocket) {
  ws = socket
}
