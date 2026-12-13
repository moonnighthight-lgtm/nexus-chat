import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Users, Settings, LogOut, Circle, X, Save, Loader2, Ban } from 'lucide-react'
import { useAuth } from '@/stores/auth'
import { useChat } from '@/stores/chat'
import { api } from '@/lib/api'
import type { PublicUser } from '@/lib/types'
import { Avatar, statusColor } from '@/pages/FriendsPanel'
import FriendsPanel from '@/pages/FriendsPanel'
import ServersPanel from '@/pages/ServersPanel'

const STATUSES = ['online', 'idle', 'dnd', 'offline'] as const

export default function ProfileSidebar({ onCloseMobile }: { onCloseMobile?: () => void }) {
  const { me, logout, setMe } = useAuth()
  const { loadConversations, setActive } = useChat()
  const [showStatus, setShowStatus] = useState(false)
  const [showSettings, setShowSettings] = useState(false)

  const [displayName, setDisplayName] = useState(me?.display_name ?? '')
  const [bio, setBio] = useState(me?.bio ?? '')
  const [avatarUrl, setAvatarUrl] = useState(me?.avatar_url ?? '')
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)

  // Blocked list
  const [blocked, setBlocked] = useState<PublicUser[]>([])
  const [loadingBlocked, setLoadingBlocked] = useState(false)
  const [unblockingId, setUnblockingId] = useState<string | null>(null)

  const loadBlocked = useCallback(async () => {
    setLoadingBlocked(true)
    try {
      const data = await api<{ blocked: PublicUser[] }>('/api/friends/blocked')
      setBlocked(data.blocked ?? [])
    } catch {
      setBlocked([])
    } finally {
      setLoadingBlocked(false)
    }
  }, [])

  function openSettingsModal() {
    setDisplayName(me?.display_name ?? '')
    setBio(me?.bio ?? '')
    setAvatarUrl(me?.avatar_url ?? '')
    setSaveMsg(null)
    setShowSettings(true)
    void loadBlocked()
  }

  async function unblockUser(userId: string) {
    setUnblockingId(userId)
    try {
      await api(`/api/friends/${userId}/unblock`, { method: 'POST' })
      setBlocked((prev) => prev.filter((u) => u.id !== userId))
    } catch {
      // silent
    } finally {
      setUnblockingId(null)
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    if (!me || !displayName.trim()) return
    setSaving(true)
    setSaveMsg(null)
    try {
      const res = await api<{ user: typeof me }>('/api/users/me', {
        method: 'PATCH',
        json: {
          display_name: displayName.trim(),
          bio: bio.trim(),
          avatar_url: avatarUrl.trim() || null,
        },
      })
      if (res.user) {
        setMe({ ...me, ...res.user })
      }
      setSaveMsg('Profil berhasil diperbarui!')
      setTimeout(() => setShowSettings(false), 900)
    } catch (err) {
      setSaveMsg((err as Error).message || 'Gagal menyimpan profil')
    } finally {
      setSaving(false)
    }
  }

  async function changeStatus(s: (typeof STATUSES)[number]) {
    setShowStatus(false)
    if (!me) return
    setMe({ ...me, status: s })
    await api('/api/users/me', {
      method: 'PATCH',
      json: { status: s },
    }).catch(() => undefined)
  }

  async function handleOpenChannel(conversationId: string) {
    await loadConversations()
    setActive(conversationId)
    onCloseMobile?.()
  }

  return (
    <>
      <div className="glass-strong flex h-full w-72 flex-col border-r border-white/10">
        <div className="relative border-b border-white/10 p-4">
          <div className="flex items-center gap-3">
            {me && <Avatar user={me} size={44} />}
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-white">{me?.display_name}</div>
              <div className="font-mono text-xs text-neon-blue">{me?.unique_id}</div>
            </div>
          </div>

          {me?.bio && <p className="mt-2 truncate text-xs text-slate-400">{me.bio}</p>}

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowStatus(!showStatus)}
              className="flex items-center gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs capitalize text-slate-300 hover:bg-white/10"
            >
              <Circle className="h-2.5 w-2.5" fill={statusColor(me?.status)} stroke="none" />
              {me?.status === 'dnd' ? 'Do Not Disturb' : me?.status}
            </button>
          </div>

          {showStatus && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass absolute left-4 right-4 top-full z-20 mt-1 rounded-xl border border-white/15 p-1"
            >
              {STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void changeStatus(s)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm capitalize text-slate-300 hover:bg-white/10"
                >
                  <Circle className="h-2.5 w-2.5" fill={statusColor(s)} stroke="none" />
                  {s === 'dnd' ? 'Do Not Disturb' : s}
                </button>
              ))}
            </motion.div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="border-b border-white/10">
            <ServersPanel onOpenChannel={(convId) => void handleOpenChannel(convId)} />
          </div>
          <div className="flex-1">
            <FriendsPanel onSelectChat={onCloseMobile} />
          </div>
        </div>

        <div className="flex gap-1 border-t border-white/10 p-2">
          <button
            type="button"
            onClick={openSettingsModal}
            className="btn-ghost flex flex-1 items-center justify-center gap-1.5 text-xs"
            title="Pengaturan"
          >
            <Settings className="h-4 w-4" />
            Pengaturan
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="btn-ghost flex flex-1 items-center justify-center gap-1.5 text-xs text-red-400 hover:bg-red-500/10"
            title="Keluar"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </div>

      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => setShowSettings(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-strong max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/15 p-6 shadow-glass"
            >
              <div className="mb-5 flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-white">Pengaturan Profil</h3>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={saveProfile} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">Nama Tampilan</label>
                  <input
                    className="input-glass w-full"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                    maxLength={50}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">Bio Singkat</label>
                  <textarea
                    className="input-glass w-full resize-none"
                    rows={3}
                    placeholder="Tulis status atau bio singkat Anda..."
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    maxLength={280}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">URL Foto Profil (Opsional)</label>
                  <input
                    className="input-glass w-full"
                    type="url"
                    placeholder="https://contoh.com"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                  />
                </div>

                <div className="rounded-xl bg-white/5 p-3">
                  <div className="text-[11px] text-slate-400">Unique ID Akun (Permanen)</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-neon-blue">{me?.unique_id}</div>
                </div>

                {saveMsg && (
                  <p className="rounded-lg bg-neon-blue/15 px-3 py-2 text-xs text-neon-blue">{saveMsg}</p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowSettings(false)}
                    className="btn-ghost px-4 py-2 text-xs"
                  >
                    Batal
                  </button>
                  <button type="submit" disabled={saving} className="btn-neon flex items-center gap-1.5 px-5 py-2 text-xs">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Simpan Perubahan
                  </button>
                </div>
              </form>

              {/* ===== Daftar Diblokir ===== */}
              <div className="mt-6 border-t border-white/10 pt-5">
                <div className="mb-3 flex items-center gap-2">
                  <Ban className="h-4 w-4 text-red-400" />
                  <h4 className="text-sm font-semibold text-white">Pengguna Diblokir</h4>
                </div>

                {loadingBlocked ? (
                  <div className="flex justify-center py-4">
                    <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                  </div>
                ) : blocked.length === 0 ? (
                  <p className="py-3 text-center text-xs text-slate-500">Belum ada pengguna yang diblokir.</p>
                ) : (
                  <div className="space-y-2">
                    {blocked.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3"
                      >
                        <Avatar user={u} size={36} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-white">{u.display_name}</div>
                          <div className="text-xs text-slate-400">{u.unique_id}</div>
                        </div>
                        <button
                          type="button"
                          disabled={unblockingId === u.id}
                          onClick={() => void unblockUser(u.id)}
                          className="rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-400 transition hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          {unblockingId === u.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            'Buka Blokir'
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

export function UsersIcon() {
  return <Users className="h-4 w-4" />
}
