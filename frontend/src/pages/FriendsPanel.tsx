import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { UserPlus, Search, Check, X, Ban, Copy, CheckCheck } from 'lucide-react'
import { api } from '@/lib/api'
import type { PublicUser, FriendWithMeta } from '@/lib/types'
import { useAuth } from '@/stores/auth'

export default function FriendsPanel() {
  const me = useAuth((s) => s.me)
  const [tab, setTab] = useState<'friends' | 'add'>('friends')
  const [friends, setFriends] = useState<FriendWithMeta[]>([])
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PublicUser[]>([])
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(true)

  async function load() {
    try {
      const data = await api<{ friends: FriendWithMeta[] }>('/api/friends')
      setFriends(data.friends)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([])
      return
    }
    const t = setTimeout(async () => {
      const data = await api<{ users: PublicUser[] }>(`/api/users/search?q=${encodeURIComponent(query.trim())}`)
      setResults(data.users)
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  async function addFriend(userId: string) {
    await api('/api/friends/request', { method: 'POST', json: { user_id: userId } })
    await load()
  }

  async function accept(id: string) {
    await api(`/api/friends/${id}/accept`, { method: 'POST' })
    await load()
  }

  async function reject(id: string) {
    await api(`/api/friends/${id}/reject`, { method: 'POST' })
    await load()
  }

  async function remove(userId: string) {
    await api(`/api/friends/${userId}`, { method: 'DELETE' })
    await load()
  }

  async function block(userId: string) {
    await api(`/api/friends/${userId}/block`, { method: 'POST' })
    await load()
  }

  const pending = friends.filter((f) => f.friendshipStatus === 'pending' && f.direction === 'incoming')
  const outgoing = friends.filter((f) => f.friendshipStatus === 'pending' && f.direction === 'outgoing')
  const accepted = friends.filter((f) => f.friendshipStatus === 'accepted')

  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1 border-b border-white/10 p-3">
        <button
          onClick={() => setTab('friends')}
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${tab === 'friends' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'}`}
        >
          Pertemanan
        </button>
        <button
          onClick={() => setTab('add')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${tab === 'add' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'}`}
        >
          <UserPlus className="h-4 w-4" />
          Tambah
        </button>
      </div>

      {tab === 'friends' ? (
        <div className="flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="skeleton h-16" />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {pending.length > 0 && (
                <section>
                  <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Permintaan Masuk ({pending.length})
                  </h3>
                  {pending.map((f) => (
                    <div key={f.id} className="glass mb-2 flex items-center gap-3 rounded-xl p-3">
                      <Avatar user={f} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">{f.display_name}</div>
                        <div className="text-xs text-slate-500">{f.unique_id}</div>
                      </div>
                      <button onClick={() => accept(f.friendshipId)} className="rounded-lg bg-emerald-500/20 p-2 text-emerald-400 hover:bg-emerald-500/30">
                        <Check className="h-4 w-4" />
                      </button>
                      <button onClick={() => reject(f.friendshipId)} className="rounded-lg bg-red-500/20 p-2 text-red-400 hover:bg-red-500/30">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </section>
              )}

              {outgoing.length > 0 && (
                <section>
                  <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Menunggu Konfirmasi
                  </h3>
                  {outgoing.map((f) => (
                    <div key={f.id} className="glass mb-2 flex items-center gap-3 rounded-xl p-3 opacity-70">
                      <Avatar user={f} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">{f.display_name}</div>
                        <div className="text-xs text-slate-500">{f.unique_id}</div>
                      </div>
                      <button onClick={() => remove(f.id)} className="btn-ghost text-xs">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </section>
              )}

              <section>
                <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Teman ({accepted.length})
                </h3>
                {accepted.length === 0 && <EmptyState text="Belum punya teman. Tambah lewat tab Tambah." />}
                {accepted.map((f) => (
                  <div key={f.id} className="glass group mb-2 flex items-center gap-3 rounded-xl p-3 transition hover:border-neon-blue/40">
                    <Avatar user={f} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-white">{f.display_name}</div>
                      <div className="text-xs text-slate-500">{f.unique_id}</div>
                    </div>
                    <button onClick={() => block(f.id)} title="Blokir" className="btn-ghost opacity-0 group-hover:opacity-100">
                      <Ban className="h-4 w-4" />
                    </button>
                    <button onClick={() => remove(f.id)} title="Hapus" className="btn-ghost opacity-0 group-hover:opacity-100">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </section>
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass mb-4 rounded-xl p-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Unique ID Anda</div>
            <button
              onClick={() => {
                void navigator.clipboard.writeText(me?.unique_id ?? '')
                setCopied(true)
                setTimeout(() => setCopied(false), 1500)
              }}
              className="flex w-full items-center justify-between rounded-lg bg-white/5 px-3 py-2 font-mono text-sm text-neon-blue hover:bg-white/10"
            >
              {me?.unique_id}
              {copied ? <CheckCheck className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            </button>
            <p className="mt-2 text-xs text-slate-500">Bagikan ID ini agar teman bisa menemukan Anda.</p>
          </motion.div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              className="input-glass pl-9"
              placeholder="Cari #NX-XXXX atau email..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="mt-3 space-y-2">
            {results.map((u) => (
              <motion.div key={u.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass flex items-center gap-3 rounded-xl p-3">
                <Avatar user={u} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-white">{u.display_name}</div>
                  <div className="text-xs text-slate-500">{u.unique_id}</div>
                </div>
                {u.id === me?.id ? (
                  <span className="text-xs text-slate-500">Anda</span>
                ) : (
                  <button onClick={() => addFriend(u.id)} className="btn-neon px-3 py-1.5 text-xs">
                    <UserPlus className="h-3.5 w-3.5" />
                    Tambah
                  </button>
                )}
              </motion.div>
            ))}
            {query.length >= 2 && results.length === 0 && <EmptyState text="Tidak ada hasil" />}
          </div>
        </div>
      )}
    </div>
  )
}

export function Avatar({ user, size = 40 }: { user: { avatar_url: string | null; display_name: string; status?: string }; size?: number }) {
  const ring =
    user.status === 'online' ? 'ring-emerald-400' : user.status === 'idle' ? 'ring-amber-400' : user.status === 'dnd' ? 'ring-red-400' : 'ring-slate-600'
  return (
    <div className={`relative shrink-0 rounded-full ring-2 ${ring}`} style={{ width: size, height: size }}>
      {user.avatar_url ? (
        <img src={user.avatar_url} alt={user.display_name} className="h-full w-full rounded-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-neon-blue/60 to-neon-purple/60 font-semibold text-white" style={{ fontSize: size * 0.4 }}>
          {user.display_name.charAt(0).toUpperCase()}
        </div>
      )}
      {user.status && (
        <span className="absolute -bottom-0.5 -right-0.5 block rounded-full border-2 border-bg-card" style={{ width: size * 0.3, height: size * 0.3, background: statusColor(user.status) }} />
      )}
    </div>
  )
}

export function statusColor(status?: string): string {
  return status === 'online' ? '#34d399' : status === 'idle' ? '#fbbf24' : status === 'dnd' ? '#f87171' : '#475569'
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <UserPlus className="mb-3 h-8 w-8 text-slate-600" />
      <p className="text-sm text-slate-500">{text}</p>
    </div>
  )
}
