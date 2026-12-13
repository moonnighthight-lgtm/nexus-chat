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
  /** Bagikan / rekam layar ke lawan (bukan ganti mode kamera biasa) */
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
/** Track kamera yang diganti saat screen share */
let cameraVideoTrack: MediaStreamTrack | null = null
let pendingOfferSdp: string | null = null
const pendingCandidates: RTCIceCandidateInit[] = []
/** Antrian pesan jika WS belum OPEN */
const outbox: unknown[] = []

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
]

function sendWs(msg: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg))
    return
  }
  outbox.push(msg)
}

function flushOutbox() {
  if (!ws || ws.readyState !== WebSocket.OPEN) return
  while (outbox.length) {
    const m = outbox.shift()
    try {
      ws.send(JSON.stringify(m))
    } catch {
      break
    }
  }
}

function stopTrack(track: MediaStreamTrack | null | undefined) {
  try {
    track?.stop()
  } catch {
    /* ignore */
  }
}

function stopStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((t) => stopTrack(t))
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

function stopLocalMedia() {
  stopStream(localStream)
  localStream = null
  stopStream(screenStream)
  screenStream = null
  cameraVideoTrack = null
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
      await pc.addIceCandidate(new RTCIceCandidate(c))
    } catch {
      /* ignore */
    }
  }
}

function mergeRemoteTrack(track: MediaStreamTrack, streams: readonly MediaStream[]) {
  const prev = useCall.getState().peerStream
  const next = new MediaStream(prev ? prev.getTracks() : [])
  const add = (t: MediaStreamTrack) => {
    if (!next.getTracks().some((x) => x.id === t.id)) next.addTrack(t)
  }
  add(track)
  streams.forEach((s) => s.getTracks().forEach(add))
  // Stream baru → React/video element pasti re-bind
  useCall.setState({ peerStream: next, status: 'active' })
}

/**
 * Selalu siapkan transceiver audio + video sendrecv
 * supaya mic & kamera kedua sisi masuk negosiasi dari awal.
 */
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

  peer.addTransceiver('audio', { direction: 'sendrecv' })
  peer.addTransceiver('video', { direction: 'sendrecv' })

  peer.ontrack = (ev) => {
    mergeRemoteTrack(ev.track, ev.streams)
  }

  peer.onconnectionstatechange = () => {
    const st = peer.connectionState
    if (st === 'connected') useCall.setState({ status: 'active' })
    if (st === 'failed') console.warn('[call] ICE/connection failed — coba panggil ulang')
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

async function attachLocalTracks(stream: MediaStream) {
  if (!pc) return
  const audio = stream.getAudioTracks()[0] ?? null
  const video = stream.getVideoTracks()[0] ?? null

  for (const t of pc.getTransceivers()) {
    const kind = t.receiver.track?.kind
    if (kind === 'audio') {
      await t.sender.replaceTrack(audio)
      t.direction = 'sendrecv'
    }
    if (kind === 'video') {
      await t.sender.replaceTrack(video)
      t.direction = 'sendrecv'
    }
  }

  // Fallback jika browser tidak pakai transceiver yang sama
  const kinds = new Set(pc.getSenders().map((s) => s.track?.kind))
  if (audio && !kinds.has('audio')) pc.addTrack(audio, stream)
  if (video && !kinds.has('video')) pc.addTrack(video, stream)
}

async function makeOfferAndSend(conversationId: string) {
  if (!pc) return
  const offer = await pc.createOffer({
    offerToReceiveAudio: true,
    offerToReceiveVideo: true,
  })
  await pc.setLocalDescription(offer)
  sendWs({
    type: 'signal',
    conversationId,
    payload: { kind: 'offer', sdp: offer.sdp } satisfies SignalPayload,
  })
}

async function applyRemoteOfferAndAnswer(conversationId: string, sdp: string) {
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
  useCall.setState({ status: 'active' })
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

    // Pastikan ada track audio
    if (!stream.getAudioTracks().length) {
      try {
        const a = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        })
        a.getAudioTracks().forEach((t) => stream.addTrack(t))
      } catch (err) {
        console.error('[call] mic required', err)
        alert('Mikrofon wajib diizinkan untuk panggilan.')
        return
      }
    }

    localStream = stream
    cameraVideoTrack = stream.getVideoTracks()[0] ?? null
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
      camOff: !stream.getVideoTracks().some((t) => t.enabled && t.readyState === 'live'),
      screenSharing: false,
    })

    sendWs({
      type: 'call',
      conversationId,
      call: { action: 'ringing', callId, video } satisfies CallPayload,
    })

    const peer = createPeer()
    await attachLocalTracks(stream)

    try {
      await makeOfferAndSend(conversationId)
    } catch (err) {
      console.error('[call] offer', err)
      get().end()
    }
    void peer
  },

  async accept() {
    const { conversationId, callId, video, direction, status } = get()
    if (!conversationId || !callId) return
    if (direction !== 'incoming' || status !== 'ringing') return

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: video
          ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
          : false,
      })

      if (!stream.getAudioTracks().length) {
        throw new Error('Tidak ada track mikrofon')
      }

      localStream = stream
      cameraVideoTrack = stream.getVideoTracks()[0] ?? null
      set({
        localStream: stream,
        status: 'connecting',
        micMuted: false,
        camOff: !video,
      })

      if (!pc) createPeer()
      await attachLocalTracks(stream)

      sendWs({
        type: 'call',
        conversationId,
        call: { action: 'accept', callId, video } satisfies CallPayload,
      })

      if (pendingOfferSdp) {
        const sdp = pendingOfferSdp
        pendingOfferSdp = null
        await applyRemoteOfferAndAnswer(conversationId, sdp)
      }
      // else: tunggu offer di handleSignal
    } catch (err) {
      console.error('[call] accept', err)
      alert('Gagal akses mikrofon/kamera. Cek izin browser lalu coba lagi.')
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
    stopLocalMedia()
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
    stopLocalMedia()
    resetUi()
  },

  toggleMic() {
    const track = localStream?.getAudioTracks()[0]
    if (!track) return
    track.enabled = !track.enabled
    set({ micMuted: !track.enabled })
  },

  async toggleCam() {
    if (!pc || !localStream) return
    const existing = localStream.getVideoTracks()[0]

    if (existing && !get().screenSharing) {
      existing.enabled = !existing.enabled
      set({ camOff: !existing.enabled })
      return
    }

    if (get().screenSharing) return // saat share layar, kamera diganti track layar

    try {
      const cam = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
      })
      const track = cam.getVideoTracks()[0]
      localStream.getVideoTracks().forEach((t) => {
        localStream!.removeTrack(t)
        stopTrack(t)
      })
      localStream.addTrack(track)
      cameraVideoTrack = track
      await attachLocalTracks(localStream)
      await makeOfferAndSend(get().conversationId!)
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
        // === Mulai bagikan layar (screen share / “rekam layar” ke lawan) ===
        const display = await navigator.mediaDevices.getDisplayMedia({
          video: {
            frameRate: { ideal: 15, max: 30 },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        })
        screenStream = display
        const screenTrack = display.getVideoTracks()[0]
        if (!screenTrack) return

        // Simpan kamera (jangan di-stop) untuk dikembalikan nanti
        cameraVideoTrack = localStream?.getVideoTracks()[0] ?? cameraVideoTrack

        const videoSender =
          pc.getTransceivers().find((t) => t.receiver.track?.kind === 'video')?.sender ??
          pc.getSenders().find((s) => s.track?.kind === 'video' || s.track == null)

        if (videoSender) {
          await videoSender.replaceTrack(screenTrack)
        } else {
          pc.addTrack(screenTrack, display)
        }

        // Preview lokal: tampilkan layar (opsional)
        if (localStream) {
          localStream.getVideoTracks().forEach((t) => {
            if (t.id !== screenTrack.id) localStream!.removeTrack(t)
          })
          if (!localStream.getVideoTracks().some((t) => t.id === screenTrack.id)) {
            localStream.addTrack(screenTrack)
          }
          set({ localStream: new MediaStream(localStream.getTracks()) })
        }

        screenTrack.onended = () => {
          if (get().screenSharing) void get().toggleScreen()
        }

        await makeOfferAndSend(conversationId)
        set({ screenSharing: true, camOff: false })
      } else {
        // === Stop share → kembalikan kamera ===
        stopStream(screenStream)
        screenStream = null

        let cam = cameraVideoTrack
        if (!cam || cam.readyState === 'ended') {
          try {
            const s = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: 'user' },
            })
            cam = s.getVideoTracks()[0]
          } catch {
            cam = null
          }
        }
        cameraVideoTrack = cam

        const videoSender =
          pc.getTransceivers().find((t) => t.receiver.track?.kind === 'video')?.sender ??
          pc.getSenders().find((s) => s.track?.kind === 'video')

        if (videoSender) await videoSender.replaceTrack(cam)

        if (localStream) {
          localStream.getVideoTracks().forEach((t) => localStream!.removeTrack(t))
          if (cam) localStream.addTrack(cam)
          set({ localStream: new MediaStream(localStream.getTracks()) })
        }

        await makeOfferAndSend(conversationId)
        set({ screenSharing: false, camOff: !cam })
      }
    } catch (err) {
      console.warn('[call] screen share', err)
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
        stopLocalMedia()
        resetUi()
      }
      return
    }

    if (data.type !== 'signal' || !data.payload) return
    const payload = data.payload
    const convId = data.conversationId ?? state.conversationId
    if (!convId) return

    if (payload.kind === 'end') {
      if (state.status !== 'idle') {
        cleanupPc()
        stopLocalMedia()
        resetUi()
      }
      return
    }

    if (payload.kind === 'offer' && payload.sdp) {
      void (async () => {
        try {
          if (!pc) createPeer()

          // Callee masih di UI Angkat → simpan saja
          if (state.direction === 'incoming' && state.status === 'ringing') {
            pendingOfferSdp = payload.sdp!
            return
          }

          // Sudah angkat / sedang call / renegotiation (screen share)
          if (
            state.status === 'connecting' ||
            state.status === 'active' ||
            (state.direction === 'incoming' && state.localStream)
          ) {
            // Perfect negotiation ringan: rollback jika kita juga punya local offer
            if (pc!.signalingState === 'have-local-offer') {
              try {
                await pc!.setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit)
              } catch {
                /* some browsers */
              }
            }
            await applyRemoteOfferAndAnswer(convId, payload.sdp!)
          }
        } catch (err) {
          console.error('[call] offer', err)
        }
      })()
      return
    }

    if (payload.kind === 'answer' && payload.sdp) {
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

    if (payload.kind === 'candidate' && payload.candidate) {
      void (async () => {
        try {
          if (!pc || !pc.remoteDescription) {
            pendingCandidates.push(payload.candidate!)
          } else {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate))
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
  if (socket && socket.readyState === WebSocket.OPEN) flushOutbox()
  else if (socket) {
    socket.addEventListener('open', () => flushOutbox(), { once: true })
  }
}
