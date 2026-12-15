import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  UserPlus,
  Search,
  Check,
  X,
  Ban,
  Copy,
  CheckCheck,
  MessageSquare,
  Loader2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { api } from '@/lib/api'
import type { PublicUser, FriendWithMeta } from '@/lib/types'
import { useAuth } from '@/stores/auth'
import { useChat } from '@/stores/chat'

export default function FriendsPanel({ onSelectChat }: { onSelectChat?: () => void }) {
  const me = useAuth((s) => s.me)
  const { loadConversations, setActive } = useChat()

  const [tab, setTab] = useState<'friends' | 'add'>('friends')
  const [friends, setFriends] = useState<FriendWithMeta[]>([])
  const [blocked, setBlocked] = useState<PublicUser[]>([])
  const [showBlocked, setShowBlocked] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PublicUser[]>([])
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  function showToast(type: 'ok' | 'err', text: string) {
    setToast({ type, text })
    setTimeout(() => setToast(null), 3200)
  }

  async function loadFriends() {
    try {
      const data = await api<{ friends: FriendWithMeta[] }>('/api/friends')
      setFriends(data.friends || [])
    } catch (err) {
      showToast('err', (err as Error).message || 'Gagal memuat daftar teman')
    }
  }

  async function loadBlocked() {
    try {
      const data = await api<{ blocked: PublicUser[] }>('/api/friends/blocked')
      setBlocked(data.blocked || [])
    } catch {
      setBlocked([])
    }
  }

  async function loadAll() {
    setLoading(true)
    await Promise.all([loadFriends(), loadBlocked()])
    setLoading(false)
  }

  useEffect(() => {
    void loadAll()
  }, [])

  // Search user
  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([])
      return
    }

    const timer = setTimeout(async () => {
      try {
        const data = await api<{ users: PublicUser[] }>(
          `/api/users/search?q=${encodeURIComponent(query.trim())}`
        )
        setResults(data.users || [])
      } catch {
        setResults([])
      }
    }, 280)

    return () => clearTimeout(timer)
  }, [query])

  async function addFriend(userId: string) {
    if (!userId || busyId) return
    setBusyId(userId)
    try {
      await api('/api/friends/request', {
        method: 'POST',
        json: { user_id: userId },
      })
      await loadFriends()
      showToast('ok', 'Permintaan pertemanan berhasil dikirim')
      setTab('friends')
      setQuery('')
      setResults([])
    } catch (err) {
      showToast('err', (err as Error).message || 'Gagal mengirim permintaan')
    } finally {
      setBusyId(null)
    }
  }

  async function accept(friendshipId: string) {
    setBusyId(friendshipId)
    try {
      await api(`/api/friends/${friendshipId}/accept`, { method: 'POST' })
      await loadFriends()
      showToast('ok', 'Pertemanan diterima')
    } catch (err) {
      showToast('err', (err as Error).message || 'Gagal menerima permintaan')
    } finally {
      setBusyId(null)
    }
  }

  async function reject(friendshipId: string) {
    setBusyId(friendshipId)
    try {
      await api(`/api/friends/${friendshipId}/reject`, { method: 'POST' })
      await loadFriends()
    } catch (err) {
      showToast('err', (err as Error).message || 'Gagal menolak')
    } finally {
      setBusyId(null)
    }
  }

  async function removeFriend(userId: string) {
    setBusyId(userId)
    try {
      await api(`/api/friends/${userId}`, { method: 'DELETE' })
      await loadFriends()
      showToast('ok', 'Teman dihapus')
    } catch (err) {
      showToast('err', (err as Error).message || 'Gagal menghapus')
    } finally {
      setBusyId(null)
    }
  }

  async function blockUser(userId: string) {
    setBusyId(userId)
    try {
      await api(`/api/friends/${userId}/block`, { method: 'POST' })
      await loadAll()
      showToast('ok', 'Pengguna berhasil diblokir')
    } catch (err) {
      showToast('err', (err as Error).message || 'Gagal memblokir')
    } finally {
      setBusyId(null)
    }
  }

  async function unblockUser(userId: string) {
    setBusyId(userId)
    try {
      await api(`/api/friends/${userId}/unblock`, { method: 'POST' })
      await loadAll()
      showToast('ok', 'Blokir berhasil dibuka')
    } catch (err) {
      showToast('err', (err as Error).message || 'Gagal membuka blokir')
    } finally {
      setBusyId(null)
    }
  }

  async function startDM(userId: string) {
    setBusyId(userId)
    try {
      const res = await api<{ conversationId: string }>('/api/chat/conversations/dm', {
        method: 'POST',
        json: { user_id: userId },
      })
      await loadConversations()
      setActive(res.conversationId)
      onSelectChat?.()
    } catch (err) {
      showToast('err', (err as Error).message || 'Gagal membuka percakapan')
    } finally {
      setBusyId(null)
    }
  }

  const pending = friends.filter(
    (f) => f.friendshipStatus === 'pending' && f.direction === 'incoming'
  )
  const outgoing = friends.filter(
    (f) => f.friendshipStatus === 'pending' && f.direction === 'outgoing'
  )
  const accepted = friends.filter((f) => f.friendshipStatus === 'accepted')

  return (
    <div className="relative flex h-full flex-col">
      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`mx-3 mt-2 rounded-xl border px-3 py-2 text-xs font-medium ${
              toast.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                : 'border-red-500/30 bg-red-500/15 text-red-300'
            }`}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-white/10 p-3">
        <button
          type="button"
          onClick={() => setTab('friends')}
          className={`relative flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${
            tab === 'friends' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Pertemanan
          {pending.length > 0 && (
            <span className="ml-1.5 rounded-full bg-neon-blue px-1.5 py-0.5 text-[10px] font-bold text-white">
              {pending.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab('add')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
            tab === 'add' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <UserPlus className="h-4 w-4" />
          Tambah
        </button>
      </div>

      {/* ===================== TAB: FRIENDS ===================== */}
      {tab === 'friends' ? (
        <div className="flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="skeleton h-16" />
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Incoming Requests */}
              {pending.length > 0 && (
                <section>
                  <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-neon-blue">
                    Permintaan Masuk ({pending.length})
                  </h3>
                  {pending.map((f) => (
                    <div
                      key={f.id}
                      className="glass mb-2 flex items-center gap-2 rounded-xl border border-neon-blue/30 p-3"
                    >
                      <Avatar user={f} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">
                          {f.display_name}
                        </div>
                        <div className="text-xs text-slate-400">{f.unique_id}</div>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === f.friendshipId}
                        onClick={() => void accept(f.friendshipId)}
                        className="rounded-lg bg-emerald-500/20 p-2 text-emerald-400 hover:bg-emerald-500/30 disabled:opacity-50"
                        title="Terima"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === f.friendshipId}
                        onClick={() => void reject(f.friendshipId)}
                        className="rounded-lg bg-red-500/20 p-2 text-red-400 hover:bg-red-500/30 disabled:opacity-50"
                        title="Tolak"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </section>
              )}

              {/* Outgoing */}
              {outgoing.length > 0 && (
                <section>
                  <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Menunggu Konfirmasi ({outgoing.length})
                  </h3>
                  {outgoing.map((f) => (
                    <div
                      key={f.id}
                      className="glass mb-2 flex items-center gap-3 rounded-xl p-3 opacity-80"
                    >
                      <Avatar user={f} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">
                          {f.display_name}
                        </div>
                        <div className="text-xs text-slate-500">{f.unique_id}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void removeFriend(f.id)}
                        className="btn-ghost text-xs text-slate-400 hover:text-red-400"
                        title="Batalkan"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </section>
              )}

              {/* Accepted Friends */}
              <section>
                <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Teman ({accepted.length})
                </h3>

                {accepted.length === 0 && (
                  <EmptyState text="Belum punya teman. Tambah lewat tab Tambah." />
                )}

                {accepted.map((f) => (
                  <div
                    key={f.id}
                    className="glass group mb-2 flex items-center gap-2 rounded-xl p-3 transition hover:border-neon-blue/40"
                  >
                    <Avatar user={f} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-white">
                        {f.display_name}
                      </div>
                      <div className="text-xs text-slate-500">{f.unique_id}</div>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === f.id}
                      onClick={() => void startDM(f.id)}
                      className="rounded-lg bg-neon-blue/20 p-2 text-neon-blue transition hover:bg-neon-blue hover:text-white disabled:opacity-50"
                      title="Kirim Pesan"
                    >
                      <MessageSquare className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void blockUser(f.id)}
                      className="btn-ghost hidden p-1.5 group-hover:block"
                      title="Blokir"
                    >
                      <Ban className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void removeFriend(f.id)}
                      className="btn-ghost hidden p-1.5 text-red-400 group-hover:block"
                      title="Hapus Teman"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </section>

              {/* Blocked Section */}
              <section className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowBlocked(!showBlocked)}
                  className="mb-2 flex w-full items-center justify-between px-1 text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-300"
                >
                  <span>Diblokir ({blocked.length})</span>
                  {showBlocked ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                {showBlocked && (
                  <div className="space-y-2">
                    {blocked.length === 0 && (
                      <p className="px-1 text-xs text-slate-500">Tidak ada pengguna yang diblokir.</p>
                    )}
                    {blocked.map((u) => (
                      <div key={u.id} className="glass flex items-center gap-3 rounded-xl p-3">
                        <Avatar user={u} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-white">
                            {u.display_name}
                          </div>
                          <div className="text-xs text-slate-500">{u.unique_id}</div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => void unblockUser(u.id)}
                          className="btn-neon px-3 py-1.5 text-xs disabled:opacity-60"
                        >
                          {busyId === u.id ? '...' : 'Buka Blokir'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      ) : (
        /* ===================== TAB: ADD ===================== */
        <div className="flex-1 overflow-y-auto p-3">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="glass mb-4 rounded-xl p-4"
          >
            <div className="mb-1 text-xs font-medium text-slate-400">Unique ID Anda</div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(me?.unique_id ?? '')
                setCopied(true)
                setTimeout(() => setCopied(false), 1500)
              }}
              className="flex w-full items-center justify-between rounded-lg bg-white/5 px-3 py-2 font-mono text-sm text-neon-blue hover:bg-white/10"
            >
              {me?.unique_id}
              {copied ? (
                <CheckCheck className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
            <p className="mt-2 text-[11px] text-slate-500">
              Bagikan ID ini agar teman bisa menemukan Anda.
            </p>
          </motion.div>

          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              className="input-glass w-full pl-9"
              placeholder="Cari #NX-XXXX, nama, atau email..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            {results.map((u) => {
              const existing = friends.find((f) => f.id === u.id)
              return (
                <motion.div
                  key={u.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="glass flex items-center gap-3 rounded-xl p-3"
                >
                  <Avatar user={u} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-white">
                      {u.display_name}
                    </div>
                    <div className="text-xs text-slate-400">{u.unique_id}</div>
                  </div>

                  {u.id === me?.id ? (
                    <span className="text-xs text-slate-500">Anda</span>
                  ) : existing?.friendshipStatus === 'accepted' ? (
                    <button
                      type="button"
                      onClick={() => void startDM(u.id)}
                      className="btn-neon flex items-center gap-1.5 px-3 py-1.5 text-xs"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Chat
                    </button>
                  ) : existing?.friendshipStatus === 'pending' ? (
                    <span className="text-xs text-slate-400">Terkirim</span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => void addFriend(u.id)}
                      className="btn-neon flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:opacity-60"
                    >
                      {busyId === u.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="h-3.5 w-3.5" />
                      )}
                      Tambah
                    </button>
                  )}
                </motion.div>
              )
            })}

            {query.length >= 2 && results.length === 0 && (
              <EmptyState text="Tidak ditemukan. Pastikan Unique ID benar (contoh: #NX-2427)." />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/* ===================== HELPERS ===================== */

export function Avatar({
  user,
  size = 40,
}: {
  user: { avatar_url: string | null; display_name: string; status?: string }
  size?: number
}) {
  const ring =
    user.status === 'online'
      ? 'ring-emerald-400'
      : user.status === 'idle'
        ? 'ring-amber-400'
        : user.status === 'dnd'
          ? 'ring-red-400'
          : 'ring-slate-600'

  return (
    <div
      className={`relative shrink-0 rounded-full ring-2 ${ring}`}
      style={{ width: size, height: size }}
    >
      {user.avatar_url ? (
        <img
          src={user.avatar_url}
          alt={user.display_name}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-neon-blue/60 to-neon-purple/60 font-semibold text-white"
          style={{ fontSize: size * 0.4 }}
        >
          {user.display_name.charAt(0).toUpperCase()}
        </div>
      )}
      {user.status && (
        <span
          className="absolute -bottom-0.5 -right-0.5 block rounded-full border-2 border-bg-card"
          style={{
            width: size * 0.3,
            height: size * 0.3,
            background: statusColor(user.status),
          }}
        />
      )}
    </div>
  )
}

export function statusColor(status?: string): string {
  return status === 'online'
    ? '#34d399'
    : status === 'idle'
      ? '#fbbf24'
      : status === 'dnd'
        ? '#f87171'
        : '#475569'
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <p className="text-sm text-slate-500">{text}</p>
    </div>
  )
}
