import { create } from 'zustand'

type CallAction = 'ringing' | 'accept' | 'decline' | 'end'
type SignalKind = 'offer' | 'answer' | 'candidate' | 'end'

type SignalPayload = {
  kind: SignalKind
  sdp?: string
  candidate?: RTCIceCandidateInit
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
let camTrackBackup: MediaStreamTrack | null = null
let pendingOfferSdp: string | null = null
const pendingCandidates: RTCIceCandidateInit[] = []

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

function sendWs(msg: unknown) {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg))
  } else {
    console.warn('[call] WS not ready', msg)
  }
}

function stopTracks(stream: MediaStream | null | undefined) {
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
  camTrackBackup = null
}

function resetUi() {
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

/** Renegotiate after addTrack / replaceTrack (screen share, add camera) */
async function renegotiate() {
  const { conversationId, direction } = useCall.getState()
  if (!pc || !conversationId) return
  // Hanya sisi yang “polite” / punya local offer role: outgoing memulai, atau siapa pun yang butuh
  try {
    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    sendWs({
      type: 'signal',
      conversationId,
      payload: { kind: 'offer', sdp: offer.sdp } satisfies SignalPayload,
    })
  } catch (err) {
    console.error('[call] renegotiate failed', err)
  }
  void direction
}

function createPeer(): RTCPeerConnection {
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
    // Satu stream gabungan agar audio selalu ikut
    const prev = useCall.getState().peerStream
    const stream = prev ?? new MediaStream()
    if (!stream.getTracks().some((t) => t.id === e.track.id)) {
      stream.addTrack(e.track)
    }
    // Kalau browser kasih streams[0], merge track-nya
    if (e.streams[0]) {
      e.streams[0].getTracks().forEach((t) => {
        if (!stream.getTracks().some((x) => x.id === t.id)) stream.addTrack(t)
      })
    }
    useCall.setState({ peerStream: stream, status: 'active' })
  }

  peer.onconnectionstatechange = () => {
    const st = peer.connectionState
    if (st === 'connected') {
      useCall.setState({ status: 'active' })
    }
    if (st === 'failed') {
      console.warn('[call] connection failed')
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
      camOff: video ? false : true,
      screenSharing: false,
    })

    sendWs({
      type: 'call',
      conversationId,
      call: { action: 'ringing', callId, video } satisfies CallPayload,
    })

    const peer = createPeer()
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
    } catch (err) {
      console.error('[call] createOffer', err)
      get().end()
    }
  },

  async accept() {
    const { conversationId, callId, video, direction, status } = get()
    if (!conversationId || !callId) return
    if (direction !== 'incoming' || status !== 'ringing') return

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: video
          ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
          : false,
      })
      localStream = stream
      set({
        localStream: stream,
        status: 'connecting',
        micMuted: false,
        camOff: !video,
      })

      const peer = pc ?? createPeer()

      for (const track of stream.getTracks()) {
        const sender = peer.getSenders().find((s) => s.track?.kind === track.kind)
        if (sender) await sender.replaceTrack(track)
        else peer.addTrack(track, stream)
      }

      sendWs({
        type: 'call',
        conversationId,
        call: { action: 'accept', callId, video } satisfies CallPayload,
      })

      const applyAnswer = async (sdp: string) => {
        if (!pc) return
        await pc.setRemoteDescription({ type: 'offer', sdp })
        await flushCandidates()
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        sendWs({
          type: 'signal',
          conversationId,
          payload: { kind: 'answer', sdp: answer.sdp } satisfies SignalPayload,
        })
        set({ status: 'active' })
      }

      if (pendingOfferSdp) {
        const sdp = pendingOfferSdp
        pendingOfferSdp = null
        await applyAnswer(sdp)
      }
      // jika offer belum ada, handleSignal('offer') akan jawab saat status connecting
    } catch (err) {
      console.error('[call] accept', err)
      alert('Gagal akses mikrofon/kamera. Izinkan permission browser.')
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
    resetUi()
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
    resetUi()
  },

  toggleMic() {
    const track = localStream?.getAudioTracks()[0]
    if (!track) return
    track.enabled = !track.enabled
    set({ micMuted: !track.enabled })
  },

  async toggleCam() {
    if (!localStream || !pc) return
    let track = localStream.getVideoTracks()[0]
    if (track) {
      track.enabled = !track.enabled
      set({ camOff: !track.enabled })
      return
    }
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
      track = cam.getVideoTracks()[0]
      localStream.addTrack(track)
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video')
      if (sender) await sender.replaceTrack(track)
      else {
        pc.addTrack(track, localStream)
        await renegotiate()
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
        const screen = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: 15 },
          audio: false,
        })
        screenStream = screen
        const track = screen.getVideoTracks()[0]
        if (!track) return

        // Simpan track kamera untuk dikembalikan nanti
        const camSender = pc.getSenders().find((s) => s.track?.kind === 'video')
        camTrackBackup = camSender?.track ?? localStream?.getVideoTracks()[0] ?? null

        if (camSender) {
          await camSender.replaceTrack(track)
        } else {
          pc.addTrack(track, screen)
          await renegotiate()
        }

        track.onended = () => {
          if (get().screenSharing) void get().toggleScreen()
        }
        set({ screenSharing: true })
      } else {
        // Kembalikan kamera
        stopTracks(screenStream)
        screenStream = null
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video')
        let back = camTrackBackup
        if (!back || back.readyState === 'ended') {
          try {
            const cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
            back = cam.getVideoTracks()[0]
            if (localStream && back) {
              localStream.getVideoTracks().forEach((t) => {
                localStream!.removeTrack(t)
                t.stop()
              })
              localStream.addTrack(back)
            }
          } catch {
            back = null
          }
        }
        if (sender) {
          await sender.replaceTrack(back)
        }
        camTrackBackup = null
        set({ screenSharing: false, localStream })
      }
    } catch (err) {
      console.warn('[call] screen share cancelled/failed', err)
    }
  },

  handleSignal(data) {
    const state = get()

    if (data.type === 'call' && data.call) {
      const call = data.call
      const convId = data.conversationId ?? state.conversationId

      if (call.action === 'ringing' && state.status === 'idle') {
        pendingOfferSdp = null
        createPeer()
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

      // Lawan mengangkat → pemanggil WAJIB keluar dari "Memanggil..."
      if (
        call.action === 'accept' &&
        state.direction === 'outgoing' &&
        call.callId === state.callId
      ) {
        set({ status: 'connecting' })
        return
      }

      if (
        (call.action === 'decline' || call.action === 'end') &&
        call.callId === state.callId
      ) {
        cleanupPc()
        stopLocal()
        resetUi()
      }
      return
    }

    if (data.type !== 'signal' || !data.payload) return
    const payload = data.payload
    const convId = data.conversationId ?? state.conversationId

    if (payload.kind === 'end') {
      if (state.status !== 'idle') {
        cleanupPc()
        stopLocal()
        resetUi()
      }
      return
    }

    // OFFER
    if (payload.kind === 'offer' && payload.sdp) {
      // Caller mengabaikan offer awalnya sendiri (sudah di-exclude di DO),
      // tapi HARUS menjawab offer renegotiation (screen share) saat active.
      void (async () => {
        try {
          if (!pc) createPeer()
          if (!pc) return

          // Incoming pertama: simpan sampai Angkat
          if (state.direction === 'incoming' && state.status === 'ringing') {
            pendingOfferSdp = payload.sdp!
            return
          }

          // Incoming sudah angkat, offer baru datang
          if (state.direction === 'incoming' && (state.status === 'connecting' || state.status === 'active')) {
            await pc.setRemoteDescription({ type: 'offer', sdp: payload.sdp })
            await flushCandidates()
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)
            sendWs({
              type: 'signal',
              conversationId: convId,
              payload: { kind: 'answer', sdp: answer.sdp } satisfies SignalPayload,
            })
            set({ status: 'active' })
            return
          }

          // Outgoing active: answer renegotiation (screen share lawan)
          if (state.direction === 'outgoing' && (state.status === 'active' || state.status === 'connecting')) {
            if (pc.signalingState === 'stable' || pc.signalingState === 'have-local-offer') {
              // glare: rollback jika perlu
              if (pc.signalingState === 'have-local-offer') {
                await pc.setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit)
              }
            }
            await pc.setRemoteDescription({ type: 'offer', sdp: payload.sdp })
            await flushCandidates()
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)
            sendWs({
              type: 'signal',
              conversationId: convId,
              payload: { kind: 'answer', sdp: answer.sdp } satisfies SignalPayload,
            })
            set({ status: 'active' })
          }
        } catch (err) {
          console.error('[call] handle offer', err)
        }
      })()
      return
    }

    // ANSWER → pemanggil benar-benar terhubung
    if (payload.kind === 'answer' && payload.sdp) {
      void (async () => {
        try {
          if (!pc) return
          // Terima answer pada outgoing, atau pada siapapun yang punya local offer
          if (pc.signalingState !== 'have-local-offer' && pc.signalingState !== 'have-local-pranswer') {
            return
          }
          await pc.setRemoteDescription({ type: 'answer', sdp: payload.sdp })
          await flushCandidates()
          set({ status: 'active' })
        } catch (err) {
          console.error('[call] handle answer', err)
        }
      })()
      return
    }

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
