import { useRef, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Mic, MicOff, Video, VideoOff, PhoneOff, MonitorUp } from 'lucide-react'
import { useCall } from '@/stores/call'

export default function CallOverlay() {
  const { status, video, localStream, peerStream, micMuted, camOff, screenSharing, toggleMic, toggleCam, toggleScreen, end } = useCall()
  const localRef = useRef<HTMLVideoElement>(null)
  const remoteRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (localRef.current && localStream) localRef.current.srcObject = localStream
  }, [localStream])

  useEffect(() => {
    if (remoteRef.current && peerStream) remoteRef.current.srcObject = peerStream
  }, [peerStream])

  if (status === 'idle') return null

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 backdrop-blur-sm"
    >
      {status === 'ringing' && (
        <div className="glass-strong rounded-3xl p-8 text-center">
          <motion.div animate={{ scale: [1, 1.06, 1] }} transition={{ repeat: Infinity, duration: 1.4 }} className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-neon-blue to-neon-purple shadow-neon-md">
            {video ? <Video className="h-9 w-9 text-white" /> : <Mic className="h-9 w-9 text-white" />}
          </motion.div>
          <h2 className="text-xl font-bold text-white">{video ? 'Video Call' : 'Voice Call'}</h2>
          <p className="mt-1 text-sm text-slate-400">Berdering...</p>
          <div className="mt-6 flex justify-center gap-4">
            <button onClick={() => void useCall.getState().accept()} className="btn-neon bg-emerald-500 px-6 shadow-none hover:brightness-110">
              Terima
            </button>
            <button onClick={end} className="btn-neon bg-red-500 px-6 shadow-none hover:brightness-110">
              <PhoneOff className="h-4 w-4" /> Tolak
            </button>
          </div>
        </div>
      )}

      {(status === 'connecting' || status === 'active') && (
        <>
          <div className="relative flex-1 w-full max-w-4xl p-4">
            <video ref={remoteRef} autoPlay playsInline className="h-full w-full rounded-2xl bg-bg-soft object-cover" />
            {!peerStream && <div className="absolute inset-0 flex items-center justify-center text-slate-400">Menghubungkan...</div>}
            <video
              ref={localRef}
              autoPlay
              playsInline
              muted
              className="absolute bottom-4 right-4 h-32 w-44 rounded-xl border border-white/20 bg-bg-soft object-cover shadow-glass sm:h-40 sm:w-56"
            />
            {screenSharing && (
              <div className="absolute left-4 top-4 rounded-full bg-neon-blue/20 px-3 py-1 text-xs font-semibold text-neon-blue">
                Membagikan layar
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pb-8">
            <button onClick={toggleMic} className={`rounded-full p-4 transition ${micMuted ? 'bg-red-500/80 text-white' : 'glass text-white hover:bg-white/20'}`} title="Mic">
              {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            <button onClick={() => void toggleCam()} className={`rounded-full p-4 transition ${camOff ? 'bg-red-500/80 text-white' : 'glass text-white hover:bg-white/20'}`} title="Kamera">
              {camOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
            </button>
            <button onClick={() => void toggleScreen()} className={`rounded-full p-4 transition ${screenSharing ? 'bg-neon-blue text-white' : 'glass text-white hover:bg-white/20'}`} title="Share screen">
              <MonitorUp className="h-5 w-5" />
            </button>
            <button onClick={end} className="rounded-full bg-red-500 p-4 text-white shadow-neon-sm transition hover:brightness-110" title="Akhiri">
              <PhoneOff className="h-5 w-5" />
            </button>
          </div>
        </>
      )}
    </motion.div>
  )
}
