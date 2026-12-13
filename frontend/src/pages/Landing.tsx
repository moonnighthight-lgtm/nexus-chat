import { motion } from 'framer-motion'
import {
  MessageSquare,
  Sparkles,
  ShieldCheck,
  Zap,
  Globe,
  Video,
  ArrowRight,
  Lock,
  Layers,
} from 'lucide-react'

const features = [
  {
    icon: Zap,
    title: 'Komunikasi Instan',
    desc: 'Pengiriman pesan latensi rendah secara real-time dengan sinkronisasi lintas perangkat.',
  },
  {
    icon: Layers,
    title: 'Ruang Kerja & Komunitas',
    desc: 'Kelola saluran diskusi tim, grup proyek, dan komunitas terstruktur dalam satu ekosistem.',
  },
  {
    icon: Video,
    title: 'Panggilan HD & Berbagi Layar',
    desc: 'Konferensi suara dan video jernih dengan fitur berbagi layar interaktif tanpa batas.',
  },
  {
    icon: ShieldCheck,
    title: 'Enkripsi & Privasi Penuh',
    desc: 'Proteksi sesi berlapis dengan identitas unik terverifikasi untuk keamanan percakapan.',
  },
]

export default function Landing({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="aurora-bg relative min-h-screen overflow-hidden text-white" data-bg>
      {/* Top Navigation Bar */}
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-neon-blue to-neon-purple shadow-neon-md">
            <MessageSquare className="h-5 w-5 text-white" />
          </div>
          <span className="font-display text-xl font-bold tracking-tight text-white">
            Nexus<span className="neon-text">Chat</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onEnter}
          className="rounded-xl border border-white/15 bg-white/5 px-5 py-2 text-sm font-medium text-white backdrop-blur-md transition hover:border-neon-blue/50 hover:bg-white/10"
        >
          Masuk ke Akun
        </button>
      </header>

      {/* Hero Section */}
      <main className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-6 pt-12 pb-24 text-center sm:pt-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="max-w-3xl"
        >
          <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-neon-blue/30 bg-neon-blue/10 px-4 py-1.5 text-xs font-medium tracking-wide text-neon-blue">
            <Sparkles className="h-3.5 w-3.5" />
            PLATFORM KOMUNIKASI GENERASI BARU
          </div>

          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-white sm:text-6xl">
            Terhubung Lebih Cepat,{' '}
            <span className="neon-text block sm:inline">Berkolaborasi Tanpa Batas.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-400 sm:text-lg">
            Ekosistem komunikasi terpadu yang dirancang untuk kecepatan, keamanan, dan kejelasan.
            Mulai percakapan pribadi, kelola ruang diskusi tim, hingga panggilan video HD dalam satu
            antarmuka futuristik.
          </p>

          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.98 }}
              onClick={onEnter}
              className="btn-neon flex w-full items-center justify-center gap-2 px-8 py-3.5 text-base font-semibold sm:w-auto"
            >
              Mulai Sekarang
              <ArrowRight className="h-5 w-5" />
            </motion.button>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Lock className="h-4 w-4 text-neon-blue" />
              <span>Gratis selamanya • ID Unik Instan • Tanpa Iklan</span>
            </div>
          </div>
        </motion.div>

        {/* Feature Grid */}
        <div className="mt-20 grid w-full grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.08, duration: 0.5 }}
              className="glass group rounded-2xl border border-white/10 p-6 text-left transition hover:border-neon-blue/40 hover:bg-white/[0.06]"
            >
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-neon-blue/10 text-neon-blue transition group-hover:scale-110">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="font-display text-base font-semibold text-white">{f.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{f.desc}</p>
            </motion.div>
          ))}
        </div>

        {/* Bottom Trust Banner */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="mt-16 flex flex-wrap items-center justify-center gap-6 border-t border-white/10 pt-8 text-xs text-slate-500"
        >
          <span className="flex items-center gap-1.5">
            <Globe className="h-4 w-4 text-neon-purple" /> Infrastruktur Edge Global
          </span>
          <span>•</span>
          <span>Sinkronisasi Riwayat Otomatis</span>
          <span>•</span>
          <span>Sistem Identitas #NX-ID</span>
        </motion.div>
      </main>
    </div>
  )
}
