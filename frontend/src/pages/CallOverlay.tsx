import { useRef, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Phone,
  MonitorUp,
  Loader2,
} from 'lucide-react'
import { useCall } from '@/stores/call'

export default function CallOverlay() {
  const {
    status,
    direction,
    video,
    localStream,
    peerStream,
    micMuted,
    camOff,
    screenSharing,
    toggleMic,
    toggleCam,
    toggleScreen,
    accept,
    decline,
    end,
  } = useCall()

  const localRef = useRef<HTMLVideoElement>(null)
  const remoteVideoRef = useRef<HTMLVideoElement>(null)
  const remoteAudioRef = useRef<HTMLAudioElement>(null)
  const [elapsed, setElapsed] = useState(0)

  // Local preview
  useEffect(() => {
    const el = localRef.current
    if (!el) return
    el.srcObject = localStream
    el.muted = true
    el.volume = 0
    if (localStream) void el.play().catch(() => undefined)
  }, [localStream])

  // Remote: video + audio terpisah (audio selalu di-play)
  useEffect(() => {
    const v = remoteVideoRef.current
    const a = remoteAudioRef.current

    if (v) {
      v.srcObject = peerStream
      v.muted = false
      if (peerStream) void v.play().catch(() => undefined)
    }
    if (a) {
      a.srcObject = peerStream
      a.muted = false
      a.volume = 1
      if (peerStream) void a.play().catch(() => undefined)
    }
  }, [peerStream])

  // Paksa play lagi saat status active (gesture user sudah lewat via Angkat)
  useEffect(() => {
    if (status !== 'active' && status !== 'connecting') return
    void remoteVideoRef.current?.play().catch(() => undefined)
    void remoteAudioRef.current?.play().catch(() => undefined)
  }, [status, peerStream])

  useEffect(() => {
    if (status !== 'active') {
      setElapsed(0)
      return
    }
    const t0 = Date.now()
    const iv = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 1000)
    return () => clearInterval(iv)
  }, [status])

  // Nada dering incoming
  useEffect(() => {
    if (status !== 'ringing' || direction !== 'incoming') return
    let ctx: AudioContext | null = null
    let stopped = false
    try {
      ctx = new AudioContext()
      const beep = () => {
        if (stopped || !ctx) return
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.frequency.value = 480
        gain.gain.value = 0.07
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start()
        setTimeout(() => {
          try {
            osc.stop()
          } catch {
            /* ignore */
          }
        }, 350)
      }
      beep()
      const iv = setInterval(beep, 1800)
      return () => {
        stopped = true
        clearInterval(iv)
        void ctx?.close()
      }
    } catch {
      return
    }
  }, [status, direction])

  if (status === 'idle') return null

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const ss = String(elapsed % 60).padStart(2, '0')
  const title = video ? 'Video Call' : 'Voice Call'
  const showRingUI = status === 'ringing'
  const showMediaUI = status === 'connecting' || status === 'active'
  const remoteHasVideo = !!peerStream?.getVideoTracks().some((t) => t.readyState === 'live')

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 backdrop-blur-md"
      >
        {/* Audio remote wajib ada (mic lawan) */}
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

        {showRingUI && (
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="glass-strong max-w-sm rounded-3xl border border-white/15 p-8 text-center shadow-glass"
          >
            <motion.div
              animate={{ scale: [1, 1.08, 1] }}
              transition={{ repeat: Infinity, duration: 1.4 }}
              className="mx-auto mb-5 flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-neon-blue to-neon-purple shadow-neon-md"
            >
              {video ? <Video className="h-10 w-10 text-white" /> : <Phone className="h-10 w-10 text-white" />}
            </motion.div>
            <h2 className="text-xl font-bold text-white">{title}</h2>
            <p className="mt-2 text-sm text-slate-400">
              {direction === 'incoming' ? 'Panggilan masuk' : 'Memanggil...'}
            </p>
            <div className="mt-8 flex items-center justify-center gap-4">
              {direction === 'incoming' ? (
                <>
                  <button
                    type="button"
                    onClick={() => void accept()}
                    className="flex items-center gap-2 rounded-full bg-emerald-500 px-6 py-3 text-sm font-semibold text-white shadow-lg hover:brightness-110"
                  >
                    <Phone className="h-4 w-4" />
                    Angkat
                  </button>
                  <button
                    type="button"
                    onClick={() => decline()}
                    className="flex items-center gap-2 rounded-full bg-red-500 px-6 py-3 text-sm font-semibold text-white shadow-lg hover:brightness-110"
                  >
                    <PhoneOff className="h-4 w-4" />
                    Tolak
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => end()}
                  className="flex items-center gap-2 rounded-full bg-red-500 px-6 py-3 text-sm font-semibold text-white shadow-lg hover:brightness-110"
                >
                  <PhoneOff className="h-4 w-4" />
                  Batalkan
                </button>
              )}
            </div>
          </motion.div>
        )}

        {showMediaUI && (
          <>
            <div className="relative w-full max-w-5xl flex-1 p-4">
              {video || remoteHasVideo || screenSharing ? (
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="h-full min-h-[50vh] w-full rounded-2xl bg-zinc-900 object-contain"
                />
              ) : (
                <div className="flex h-full min-h-[50vh] w-full flex-col items-center justify-center rounded-2xl bg-zinc-900">
                  <div className="mb-4 flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-neon-blue/40 to-neon-purple/40">
                    {status === 'connecting' ? (
                      <Loader2 className="h-12 w-12 animate-spin text-white/80" />
                    ) : (
                      <Phone className="h-12 w-12 text-white/80" />
                    )}
                  </div>
                  <p className="text-lg font-semibold text-white">
                    {status === 'connecting' ? 'Menghubungkan...' : 'Panggilan suara'}
                  </p>
                  {status === 'active' && (
                    <p className="mt-1 font-mono text-sm text-slate-400">
                      {mm}:{ss}
                    </p>
                  )}
                </div>
              )}

              {status === 'connecting' && !peerStream && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <p className="flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-sm text-slate-200">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Menyambungkan audio & video...
                  </p>
                </div>
              )}

              <video
                ref={localRef}
                autoPlay
                playsInline
                muted
                className={`absolute bottom-6 right-6 h-28 w-40 rounded-xl border border-white/20 bg-zinc-800 object-cover shadow-glass sm:h-36 sm:w-52 ${
                  camOff && !screenSharing ? 'opacity-30' : ''
                }`}
              />

              {screenSharing && (
                <div className="absolute left-6 top-6 rounded-full bg-neon-blue/30 px-3 py-1.5 text-xs font-semibold text-neon-blue">
                  Membagikan layar
                </div>
              )}
              {status === 'active' && (
                <div className="absolute left-1/2 top-6 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 font-mono text-xs text-white">
                  {mm}:{ss}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pb-10">
              <button
                type="button"
                onClick={toggleMic}
                className={`rounded-full p-4 transition ${
                  micMuted ? 'bg-red-500 text-white' : 'glass text-white hover:bg-white/15'
                }`}
                title="Mute mikrofon"
              >
                {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() => void toggleCam()}
                className={`rounded-full p-4 transition ${
                  camOff && !screenSharing ? 'bg-red-500 text-white' : 'glass text-white hover:bg-white/15'
                }`}
                title="Kamera"
              >
                {camOff && !screenSharing ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() => void toggleScreen()}
                className={`rounded-full p-4 transition ${
                  screenSharing ? 'bg-neon-blue text-white' : 'glass text-white hover:bg-white/15'
                }`}
                title="Bagikan layar (screen share)"
              >
                <MonitorUp className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => end()}
                className="rounded-full bg-red-500 p-4 text-white shadow-lg hover:brightness-110"
                title="Akhiri"
              >
                <PhoneOff className="h-5 w-5" />
              </button>
            </div>
          </>
        )}
      </motion.div>
    </AnimatePresence>
  )
}
