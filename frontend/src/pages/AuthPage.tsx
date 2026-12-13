import { useState } from 'react'
import { motion } from 'framer-motion'
import { MessageSquare, Loader2 } from 'lucide-react'
import { useAuth } from '@/stores/auth'

type Mode = 'login' | 'register'

export default function AuthPage({ onGoogle }: { onGoogle: () => void }) {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const { login, register } = useAuth()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        const finalName = displayName.trim() || email.split('@')[0]
        await register(email, password, finalName)
      }
    } catch (err) {
      setError((err as Error).message || 'Terjadi kesalahan saat memproses akun')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="aurora-bg relative z-10" data-bg>
      <div className="flex min-h-screen items-center justify-center px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="glass-strong relative z-20 w-full max-w-md rounded-3xl border border-white/15 p-8 shadow-glass"
        >
          {/* Logo & Title */}
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-neon-blue to-neon-purple shadow-neon-md">
              <MessageSquare className="h-7 w-7 text-white" />
            </div>
            <h1 className="font-display text-2xl font-bold text-white">
              {mode === 'login' ? 'Masuk ke NexusChat' : 'Buat Identitas NexusChat'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-400">
              {mode === 'login'
                ? 'Akses ruang kerja dan percakapan Anda'
                : 'Dapatkan ID unik #NX Anda secara otomatis'}
            </p>
          </div>

          {/* Tab Switcher Masuk / Daftar */}
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-white/5 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setError(null)
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'login'
                  ? 'bg-gradient-to-r from-neon-blue to-neon-purple text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setError(null)
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'register'
                  ? 'bg-gradient-to-r from-neon-blue to-neon-purple text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Daftar Baru
            </button>
          </div>

          {/* Google OAuth Button */}
          <button
            type="button"
            onClick={onGoogle}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-white/15 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
          >
            <GoogleIcon />
            Lanjut dengan Google
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-xs text-slate-500">atau gunakan email</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          {/* Form Email & Password */}
          <form onSubmit={submit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <input
                  className="input-glass w-full"
                  placeholder="Nama Tampilan (Contoh: Raka Pratama)"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  maxLength={50}
                />
              </div>
            )}
            <div>
              <input
                className="input-glass w-full"
                type="email"
                placeholder="Alamat Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <div>
              <input
                className="input-glass w-full"
                type="password"
                placeholder="Kata Sandi (minimal 8 karakter)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </div>

            {error && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400"
              >
                {error}
              </motion.p>
            )}

            <button type="submit" disabled={busy} className="btn-neon flex w-full items-center justify-center gap-2 py-3">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'login' ? 'Masuk Sekarang' : 'Buat Akun & Dapatkan #NX-ID'}
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A10.99 10.99 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
    </svg>
  )
}
