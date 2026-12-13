import { motion } from 'framer-motion'
import { MessageCircle, Sparkles, Shield, Zap, Users, Video } from 'lucide-react'

const features = [
  { icon: Zap, title: 'Real-Time', desc: 'Pesan instan via WebSocket' },
  { icon: Users, title: 'Server & Grup', desc: 'Komunitas seperti Discord' },
  { icon: Video, title: 'Voice & Video', desc: 'WebRTC + screen sharing' },
  { icon: Shield, title: 'Aman', desc: 'JWT & validasi ketat' },
]

export default function Landing({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="aurora-bg" data-bg>
      <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-16">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="max-w-2xl text-center">
          <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-neon-blue/30 bg-neon-blue/10 px-4 py-1.5 text-xs font-medium text-neon-blue">
            <Sparkles className="h-3.5 w-3.5" />
            Komunikasi All-in-One
          </div>
          <h1 className="font-display text-5xl font-bold leading-tight text-white sm:text-6xl">
            Nexus<span className="neon-text">Chat</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-slate-400">
            Gabungan terbaik dari WhatsApp, Telegram, Discord, dan Teams. Chat real-time, panggilan
            video, server komunitas — semua dalam satu platform.
          </p>
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.98 }}
            onClick={onEnter}
            className="btn-neon mt-8 px-8 py-3 text-base"
          >
            <MessageCircle className="h-5 w-5" />
            Mulai Sekarang
          </motion.button>
        </motion.div>

        <div className="mt-16 grid w-full max-w-3xl grid-cols-2 gap-4 sm:grid-cols-4">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.08, duration: 0.5 }}
              className="glass rounded-2xl p-5 text-center"
            >
              <f.icon className="mx-auto mb-3 h-6 w-6 text-neon-blue" />
              <div className="text-sm font-semibold text-white">{f.title}</div>
              <div className="mt-1 text-xs text-slate-400">{f.desc}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}
