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
}

export type CallState = {
  callId: string | null
  conversationId: string | null
  video: boolean
  direction: 'idle' | 'outgoing' | 'incoming'
  status: 'idle' | 'ringing' | 'connecting' | 'active'
  peerStream: MediaStream | null
  localStream: MediaStream | null
  micMuted: boolean
  camOff: boolean
  screenSharing: boolean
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
/** Offer dari caller — baru di-setRemoteDescription saat user tekan Angkat */
let pendingOfferSdp: string | null = null
const pendingCandidates: RTCIceCandidateInit[] = []

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

function sendWs(msg: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg))
  } else {
    console.warn('[call] WS belum siap', msg)
  }
}

function stopTracks(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => {
    try {
      t.stop()
    } catch {
      /* ignore */
    }
  })
}

function cleanupPc() {
  try {
    pc?.close()
  } catch {
    /* ignore */
  }
  pc = null
  pendingOfferSdp = null
  pendingCandidates.length = 0
}

function stopLocal() {
  stopTracks(localStream)
  localStream = null
  stopTracks(screenStream)
  screenStream = null
}

function createPeer(onRemote: (stream: MediaStream) => void): RTCPeerConnection {
  if (pc) {
    try {
      pc.close()
    } catch {
      /* ignore */
    }
  }
  const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS })
  pc = peer

  peer.ontrack = (e) => {
    // Gabungkan track ke satu MediaStream agar audio+video ikut
    let stream = e.streams[0]
    if (!stream) {
      stream = new MediaStream()
      stream.addTrack(e.track)
    }
    onRemote(stream)
  }

  peer.onconnectionstatechange = () => {
    if (peer.connectionState === 'connected') {
      useCall.setState({ status: 'active' })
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
      } satisfies SignalPayload,
    })
  }

  return peer
}

async function flushCandidates() {
  if (!pc?.remoteDescription) return
  while (pendingCandidates.length) {
    const c = pendingCandidates.shift()
    if (!c) break
    try {
      await pc.addIceCandidate(c)
    } catch {
      /* ignore */
    }
  }
}

function resetUiState() {
  useCall.setState({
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

  async startCall(conversationId, video, stream) {
    if (get().status !== 'idle') get().end()

    localStream = stream
    const callId = crypto.randomUUID()
    pendingOfferSdp = null

    set({
      conversationId,
      video,
      callId,
      direction: 'outgoing',
      status: 'ringing',
      localStream: stream,
      peerStream: null,
      micMuted: false,
      camOff: !stream.getVideoTracks().some((t) => t.enabled),
      screenSharing: false,
    })

    // 1) Beritahu lawan: ada panggilan masuk
    sendWs({
      type: 'call',
      conversationId,
      call: { action: 'ringing', callId, video } satisfies CallPayload,
    })

    // 2) Caller buat PC + offer (callee belum answer sampai tekan Angkat)
    const peer = createPeer((remote) => {
      set({ peerStream: remote })
      if (get().status === 'connecting' || get().status === 'active') {
        set({ status: 'active' })
      }
    })

    for (const track of stream.getTracks()) {
      peer.addTrack(track, stream)
    }

    try {
      const offer = await peer.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      })
      await peer.setLocalDescription(offer)
      sendWs({
        type: 'signal',
        conversationId,
        payload: { kind: 'offer', sdp: offer.sdp } satisfies SignalPayload,
      })
      // Tetap "ringing" di UI outgoing sampai lawan accept / media nyambung
      // status connecting hanya setelah lawan accept
    } catch (err) {
      console.error('[call] offer failed', err)
      get().end()
    }
  },

  async accept() {
    const { conversationId, callId, video, direction, status } = get()
    if (!conversationId || !callId) return
    if (direction !== 'incoming' || status !== 'ringing') return

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
        video: video
          ? {
              facingMode: 'user',
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : false,
      })
      localStream = stream
      set({
        localStream: stream,
        status: 'connecting',
        micMuted: false,
        camOff: !video,
      })

      const peer =
        pc ??
        createPeer((remote) => {
          set({ peerStream: remote, status: 'active' })
        })

      // Pasang track lokal
      for (const track of stream.getTracks()) {
        const sender = peer.getSenders().find((s) => s.track?.kind === track.kind)
        if (sender) await sender.replaceTrack(track)
        else peer.addTrack(track, stream)
      }

      // Beritahu caller: diangkat
      sendWs({
        type: 'call',
        conversationId,
        call: { action: 'accept', callId, video } satisfies CallPayload,
      })

      // Baru sekarang set remote offer + buat answer
      if (!pendingOfferSdp) {
        console.warn('[call] belum ada offer, menunggu...')
        // offer mungkin masih dalam perjalanan; answer dibuat saat offer datang
        return
      }

      await peer.setRemoteDescription({ type: 'offer', sdp: pendingOfferSdp })
      pendingOfferSdp = null
      await flushCandidates()

      const answer = await peer.createAnswer()
      await peer.setLocalDescription(answer)
      sendWs({
        type: 'signal',
        conversationId,
        payload: { kind: 'answer', sdp: answer.sdp } satisfies SignalPayload,
      })
      set({ status: 'active' })
    } catch (err) {
      console.error('[call] accept failed', err)
      alert('Gagal mengakses mikrofon/kamera. Izinkan di browser lalu coba lagi.')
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
    resetUiState()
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
        payload: { kind: 'end' } satisfies SignalPayload,
      })
    }
    cleanupPc()
    stopLocal()
    resetUiState()
  },

  toggleMic() {
    const track = localStream?.getAudioTracks()[0]
    if (!track) return
    track.enabled = !track.enabled
    set({ micMuted: !track.enabled })
  },

  async toggleCam() {
    if (!localStream) return
    let track = localStream.getVideoTracks()[0]
    if (track) {
      track.enabled = !track.enabled
      set({ camOff: !track.enabled })
      return
    }
    try {
      const cam = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
      })
      track = cam.getVideoTracks()[0]
      localStream.addTrack(track)
      if (pc) {
        pc.addTrack(track, localStream)
      }
      set({ localStream, camOff: false, video: true })
    } catch {
      /* deny */
    }
  },

  async toggleScreen() {
    const { conversationId, screenSharing } = get()
    if (!conversationId || !pc) return
    try {
      if (!screenSharing) {
        const screen = await navigator.mediaDevices.getDisplayMedia({ video: true })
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
        stopTracks(screenStream)
        screenStream = null
        let camTrack = localStream?.getVideoTracks()[0]
        if (!camTrack) {
          const cam = await navigator.mediaDevices.getUserMedia({ video: true })
          camTrack = cam.getVideoTracks()[0]
          localStream?.addTrack(camTrack)
        }
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video')
        if (sender && camTrack) await sender.replaceTrack(camTrack)
        set({ screenSharing: false })
      }
    } catch {
      /* cancel */
    }
  },

  handleSignal(data) {
    const state = get()

    // ——— Call control ———
    if (data.type === 'call' && data.call) {
      const call = data.call
      const convId = data.conversationId ?? state.conversationId

      // Panggilan masuk — HANYA UI ringing, JANGAN answer
      if (call.action === 'ringing' && state.status === 'idle') {
        pendingOfferSdp = null
        createPeer((remote) => {
          set({ peerStream: remote })
          if (get().status === 'connecting' || get().status === 'active') {
            set({ status: 'active' })
          }
        })
        set({
          conversationId: convId ?? null,
          callId: call.callId,
          video: call.video,
          direction: 'incoming',
          status: 'ringing',
          peerStream: null,
          localStream: null,
        })
        return
      }

      // Lawan mengangkat (kita yang outgoing)
      if (call.action === 'accept' && state.direction === 'outgoing' && call.callId === state.callId) {
        set({ status: 'connecting' })
        return
      }

      if (
        (call.action === 'decline' || call.action === 'end') &&
        call.callId === state.callId
      ) {
        cleanupPc()
        stopLocal()
        resetUiState()
      }
      return
    }

    // ——— SDP / ICE ———
    if (data.type !== 'signal' || !data.payload) return
    const payload = data.payload
    const convId = data.conversationId ?? state.conversationId

    if (payload.kind === 'end') {
      if (state.status !== 'idle') {
        cleanupPc()
        stopLocal()
        resetUiState()
      }
      return
    }

    // OFFER — hanya untuk incoming; simpan, JANGAN auto-answer
    if (payload.kind === 'offer' && payload.sdp) {
      if (state.direction === 'outgoing') return // ignore (bukan untuk kita)

      pendingOfferSdp = payload.sdp

      // Jika user sudah tekan Angkat sebelum offer sampai → selesaikan answer sekarang
      if (state.status === 'connecting' || state.status === 'active') {
        void (async () => {
          try {
            if (!pc) {
              createPeer((remote) => set({ peerStream: remote, status: 'active' }))
            }
            if (!pc || !pendingOfferSdp) return
            await pc.setRemoteDescription({ type: 'offer', sdp: pendingOfferSdp })
            pendingOfferSdp = null
            await flushCandidates()
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)
            sendWs({
              type: 'signal',
              conversationId: convId,
              payload: { kind: 'answer', sdp: answer.sdp } satisfies SignalPayload,
            })
            set({ status: 'active' })
          } catch (err) {
            console.error('[call] late answer', err)
          }
        })()
      }
      return
    }

    // ANSWER — hanya untuk outgoing (caller)
    if (payload.kind === 'answer' && payload.sdp) {
      if (state.direction !== 'outgoing') return
      void (async () => {
        try {
          if (!pc) return
          if (pc.signalingState !== 'have-local-offer') return
          await pc.setRemoteDescription({ type: 'answer', sdp: payload.sdp })
          await flushCandidates()
          set({ status: 'active' })
        } catch (err) {
          console.error('[call] answer', err)
        }
      })()
      return
    }

    // ICE
    if (payload.kind === 'candidate' && payload.candidate) {
      void (async () => {
        try {
          if (!pc || !pc.remoteDescription) {
            pendingCandidates.push(payload.candidate!)
          } else {
            await pc.addIceCandidate(payload.candidate)
          }
        } catch {
          /* ignore */
        }
      })()
    }
  },
}))

export function attachSocket(socket: WebSocket | null) {
  ws = socket
}
