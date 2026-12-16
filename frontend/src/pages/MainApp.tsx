import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Compass,
  Hash,
  Users,
  Settings,
  Search,
  Sparkles,
  Bookmark,
  BellOff,
  X,
  Plus,
  Loader2,
  SlidersHorizontal,
  Shield,
  Palette,
  LogOut,
  Circle,
  MessageCircle,
} from 'lucide-react'
import { api, resolveAvatarUrl } from '@/lib/api'
import { useAuth } from '@/stores/auth'
import { useChat } from '@/stores/chat'
import { useUI, type GalleryTheme } from '@/stores/ui'
import { Avatar, statusColor } from '@/pages/FriendsPanel'
import FriendsPanel from '@/pages/FriendsPanel'
import ServersPanel from '@/pages/ServersPanel'
import ChatView from '@/pages/ChatView'
import CallOverlay from '@/pages/CallOverlay'
import { useRealtime } from '@/hooks/useRealtime'

const STATUSES = ['online', 'idle', 'dnd', 'offline'] as const

export default function MainApp() {
  useRealtime()
  const { me, logout, setMe } = useAuth()
  const { loadConversations, conversations, activeId, setActive, loadMessages, messages } = useChat()
  const {
    prefs,
    setTheme,
    setDensity,
    updatePref,
    activeSpace,
    setActiveSpace,
    vanishMode,
    archiveOpen,
    setArchiveOpen,
    prefsOpen,
    setPrefsOpen,
    savedConvIds,
    mutedConvIds,
    starredMsgIds,
    toggleSavedConv,
    toggleMutedConv,
  } = useUI()

  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'unread' | 'group' | 'saved'>('all')
  const [search, setSearch] = useState('')
  const [statusMenuOpen, setStatusMenuOpen] = useState(false)
  const [noteModalOpen, setNoteModalOpen] = useState(false)
  const [noteDraft, setNoteDraft] = useState(prefs.myNote)
  const [archiveTab, setArchiveTab] = useState<'media' | 'starred'>('media')
  const [prefsTab, setPrefsTab] = useState<'canvas' | 'interaction' | 'account'>('canvas')
  const [displayName, setDisplayName] = useState(me?.display_name ?? '')
  const [bio, setBio] = useState(me?.bio ?? '')
  const [savingProfile, setSavingProfile] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void (async () => {
      await loadConversations()
      setLoading(false)
    })()
  }, [loadConversations])

  useEffect(() => {
    if (activeId && !messages[activeId]) void loadMessages(activeId)
  }, [activeId, messages, loadMessages])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setActiveSpace('atelier')
        searchInputRef.current?.focus()
      } else if (e.key === 'Escape') {
        setPrefsOpen(false)
        setNoteModalOpen(false)
        setStatusMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setActiveSpace, setPrefsOpen])

  async function openConversation(id: string) {
    setActive(id)
    if (!messages[id]) await loadMessages(id)
  }

  async function changeStatus(s: (typeof STATUSES)[number]) {
    setStatusMenuOpen(false)
    if (!me) return
    setMe({ ...me, status: s })
    await api('/api/users/me', { method: 'PATCH', json: { status: s } }).catch(() => undefined)
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault()
    if (!me || !displayName.trim()) return
    setSavingProfile(true)
    try {
      const res = await api<{ user: typeof me }>('/api/users/me', {
        method: 'PATCH',
        json: { display_name: displayName.trim(), bio: bio.trim() },
      })
      if (res.user) setMe({ ...me, ...res.user })
      setPrefsOpen(false)
    } finally {
      setSavingProfile(false)
    }
  }

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase()
    return conversations.filter((c) => {
      if (filter === 'unread' && c.unreadCount === 0) return false
      if (filter === 'group' && c.type === 'dm') return false
      if (filter === 'saved' && !savedConvIds.includes(c.id)) return false
      if (q) {
        const title = (c.title || '').toLowerCase()
        const participantMatch = c.participants.some((p) =>
          p.display_name.toLowerCase().includes(q)
        )
        const lastText = (c.lastMessage?.content || '').toLowerCase()
        return title.includes(q) || participantMatch || lastText.includes(q)
      }
      return true
    })
  }, [conversations, filter, savedConvIds, search])

  const activeConv = conversations.find((c) => c.id === activeId)
  const activeOther = activeConv?.participants.find((p) => p.id !== me?.id) ?? activeConv?.participants[0]
  const activeMessages = activeId ? messages[activeId] ?? [] : []
  const starredMessages = activeMessages.filter((m) => starredMsgIds.includes(m.id))
  const mediaMessages = activeMessages.filter((m) => m.type === 'image' && m.file)

  return (
    <div
      className={`relative flex h-screen w-screen overflow-hidden ${
        vanishMode ? 'vanish-active' : ''
      }`}
    >
      {/* 1. LEFTMOST SCULPTURAL NAVIGATION RAIL */}
      <nav
        aria-label="Navigasi Ruang NexusChat"
        className="glass-rail z-30 flex h-full w-[68px] shrink-0 flex-col items-center justify-between border-r py-4 sm:w-[74px]"
      >
        <div className="flex w-full flex-col items-center gap-3">
          {/* Brand Monogram */}
          <button
            type="button"
            onClick={() => setActiveSpace('atelier')}
            title="NexusChat — Spatial Editorial Messaging"
            className="flex h-11 w-11 items-center justify-center rounded-2xl shadow-md transition-transform hover:scale-105"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-contrast)' }}
          >
            <span className="font-display text-2xl italic font-bold">N</span>
          </button>

          <div className="h-[1px] w-7 opacity-20" style={{ background: 'var(--text-primary)' }} />

          {/* Space 1: Personal Atelier (Chats) */}
          <button
            type="button"
            onClick={() => setActiveSpace('atelier')}
            title="Personal Atelier — Percakapan"
            className="group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all"
          >
            <span
              className={`absolute left-0 w-1 rounded-r-full transition-all ${
                activeSpace === 'atelier' ? 'h-7 opacity-100' : 'h-0 opacity-0'
              }`}
              style={{ background: 'var(--accent-primary)' }}
            />
            <div className="v-card flex h-11 w-11 items-center justify-center rounded-2xl border">
              <Compass className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
            </div>
          </button>

          {/* Space 2: Sanctuary Servers */}
          <button
            type="button"
            onClick={() => setActiveSpace('servers')}
            title="Sanctuary — Server & Kanal Komunitas"
            className="group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all"
          >
            <span
              className={`absolute left-0 w-1 rounded-r-full transition-all ${
                activeSpace === 'servers' ? 'h-7 opacity-100' : 'h-0 opacity-0'
              }`}
              style={{ background: 'var(--accent-secondary)' }}
            />
            <div className="v-card flex h-11 w-11 items-center justify-center rounded-2xl border">
              <Hash className="h-5 w-5" style={{ color: 'var(--accent-secondary)' }} />
            </div>
          </button>

          {/* Space 3: Lingkaran & Pertemanan */}
          <button
            type="button"
            onClick={() => setActiveSpace('friends')}
            title="Lingkaran & Pertemanan (#NX-ID)"
            className="group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all"
          >
            <span
              className={`absolute left-0 w-1 rounded-r-full transition-all ${
                activeSpace === 'friends' ? 'h-7 opacity-100' : 'h-0 opacity-0'
              }`}
              style={{ background: '#C084FC' }}
            />
            <div className="v-card flex h-11 w-11 items-center justify-center rounded-2xl border">
              <Users className="h-5 w-5 text-purple-400" />
            </div>
          </button>

          {/* Quick Add Friend */}
          <button
            type="button"
            onClick={() => setActiveSpace('friends')}
            title="Tambah Teman Baru"
            className="v-card flex h-10 w-10 items-center justify-center rounded-2xl border border-dashed transition-transform hover:scale-105"
          >
            <Plus className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />
          </button>
        </div>

        {/* Bottom Controls: 3 Theme Swatches, Preferences, User Aura */}
        <div className="flex flex-col items-center gap-3">
          <div className="v-card flex flex-col items-center gap-2 rounded-2xl border p-1.5">
            {(
              [
                { id: 'theme-obsidian', bg: 'bg-[#0C0D10] border-[#D4A373]', title: 'Obsidian Gallery' },
                { id: 'theme-alabaster', bg: 'bg-[#F6F4EF] border-stone-400', title: 'Alabaster Museum' },
                { id: 'theme-celadon', bg: 'bg-[#1C332D] border-emerald-300', title: 'Celadon Silk' },
              ] as { id: GalleryTheme; bg: string; title: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.title}
                onClick={() => setTheme(t.id)}
                className={`h-4 w-4 rounded-full border transition-transform hover:scale-125 ${t.bg} ${
                  prefs.theme === t.id ? 'ring-2 ring-[#D4A373] ring-offset-1 ring-offset-black' : ''
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setDisplayName(me?.display_name ?? '')
              setBio(me?.bio ?? '')
              setPrefsOpen(true)
            }}
            title="NexusChat Preferences & Profil"
            className="v-card group flex h-10 w-10 items-center justify-center rounded-2xl border transition-transform hover:scale-105"
          >
            <Settings className="h-4 w-4 transition-transform duration-500 group-hover:rotate-90" />
          </button>

          {/* Avatar & Presence Status Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setStatusMenuOpen((v) => !v)}
              title={`Status: ${me?.status ?? 'online'}`}
              className="relative block"
            >
              {me && <Avatar user={{ ...me, avatar_url: resolveAvatarUrl(me.avatar_url) }} size={40} />}
            </button>

            {statusMenuOpen && (
              <div className="glass-strong absolute bottom-0 left-14 z-50 w-48 space-y-1 rounded-2xl border p-2 shadow-2xl">
                <p
                  className="px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-widest"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Status Kehadiran
                </p>
                {STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void changeStatus(s)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium capitalize hover:bg-white/10"
                  >
                    <Circle className="h-2.5 w-2.5" fill={statusColor(s)} stroke="none" />
                    <span>{s === 'dnd' ? 'Do Not Disturb' : s}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* 2. SECONDARY CONTEXTUAL SIDEBAR */}
      <aside className="glass-sidebar z-20 flex h-full w-full shrink-0 flex-col border-r md:w-[345px] lg:w-[370px]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <div>
            <h1 className="editorial-title font-display text-2xl leading-none tracking-tight">
              NexusChat{' '}
              <span className="italic font-normal opacity-80">
                {activeSpace === 'atelier'
                  ? 'Atelier'
                  : activeSpace === 'servers'
                    ? 'Sanctuary'
                    : 'Lingkaran'}
              </span>
            </h1>
            <p
              className="mt-1 font-mono text-[10px] uppercase tracking-widest"
              style={{ color: 'var(--text-muted)' }}
            >
              {me?.unique_id ?? 'SPATIAL MESSAGING'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setDisplayName(me?.display_name ?? '')
              setBio(me?.bio ?? '')
              setPrefsOpen(true)
            }}
            title="Preferensi & Estetika"
            className="v-card flex h-8 w-8 items-center justify-center rounded-xl border transition-transform hover:scale-105"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* SPACE A: PERSONAL ATELIER (CONVERSATIONS + AURA NOTES) */}
        {activeSpace === 'atelier' && (
          <div className="flex flex-1 flex-col overflow-hidden">
            {/* Aura Notes & Online Friends Strip */}
            <div className="border-b px-4 py-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="no-scrollbar flex items-center gap-3 overflow-x-auto pt-3 pb-1">
                {/* My Aura Note */}
                <button
                  type="button"
                  onClick={() => {
                    setNoteDraft(prefs.myNote)
                    setNoteModalOpen(true)
                  }}
                  className="group relative flex w-[66px] shrink-0 flex-col items-center"
                >
                  <div className="v-card absolute -top-3 z-10 max-w-[78px] truncate rounded-xl border px-2 py-0.5 text-[9.5px] font-medium shadow-2xs transition-transform group-hover:-translate-y-0.5">
                    {prefs.myNote}
                  </div>
                  <div
                    className="relative mt-2 rounded-2xl border border-dashed p-[2px]"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    {me && (
                      <Avatar
                        user={{ ...me, avatar_url: resolveAvatarUrl(me.avatar_url) }}
                        size={44}
                      />
                    )}
                  </div>
                  <span
                    className="mt-1.5 w-full truncate text-center text-[10.5px] font-medium"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Catatanmu
                  </span>
                </button>

                {/* Active Contacts Pills */}
                {conversations.slice(0, 6).map((c) => {
                  const person = c.participants.find((p) => p.id !== me?.id) ?? c.participants[0]
                  const label = c.type === 'dm' ? person?.display_name ?? c.title : c.title
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => void openConversation(c.id)}
                      className="group relative flex w-[66px] shrink-0 flex-col items-center"
                    >
                      <div className="mt-2 rounded-2xl p-[2px] transition-transform group-hover:scale-105">
                        <Avatar
                          user={{
                            avatar_url: resolveAvatarUrl(c.icon || person?.avatar_url),
                            display_name: label ?? '?',
                            status: person?.status,
                          }}
                          size={44}
                        />
                      </div>
                      <span
                        className="mt-1.5 w-full truncate text-center text-[10.5px] font-medium"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {label ?? 'Ruang'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Search & Filter Pills */}
            <div className="space-y-2.5 px-4 pt-3 pb-2">
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 h-3.5 w-3.5"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari percakapan, nama, atau pesan..."
                  className="v-card w-full rounded-xl border py-2 pl-9 pr-12 text-xs font-medium focus:outline-none"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 text-xs opacity-65 hover:opacity-100"
                  >
                    ✕
                  </button>
                ) : (
                  <span
                    className="pointer-events-none absolute right-2.5 rounded border px-1.5 py-0.5 font-mono text-[9px]"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    ⌘K
                  </span>
                )}
              </div>

              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'unread', label: 'Belum Dibaca' },
                    { id: 'group', label: 'Grup & Kanal' },
                    { id: 'saved', label: 'Tersimpan' },
                  ] as const
                ).map((pill) => {
                  const active = filter === pill.id
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setFilter(pill.id)}
                      className={`shrink-0 rounded-xl px-3 py-1 text-[11px] transition-all ${
                        active ? 'font-semibold' : 'v-card border font-medium'
                      }`}
                      style={
                        active
                          ? { background: 'var(--accent-primary)', color: 'var(--accent-contrast)' }
                          : undefined
                      }
                    >
                      {pill.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Conversation Stream */}
            <div className="flex-1 space-y-1 overflow-y-auto px-3 py-1.5">
              {loading ? (
                <div className="space-y-2 p-2">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="skeleton h-16" />
                  ))}
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="flex h-52 flex-col items-center justify-center px-6 text-center">
                  <MessageCircle className="mb-2.5 h-9 w-9 opacity-30" />
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Belum ada percakapan di filter ini. Tambah teman lewat ikon Lingkaran di bilah kiri.
                  </p>
                </div>
              ) : (
                filteredConversations.map((c) => {
                  const selected = activeId === c.id
                  const other = c.participants.find((p) => p.id !== me?.id) ?? c.participants[0]
                  const title = c.type === 'dm' ? other?.display_name ?? c.title : c.title
                  const isMuted = mutedConvIds.includes(c.id)
                  const isSaved = savedConvIds.includes(c.id)

                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => void openConversation(c.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition-all ${
                        selected ? 'v-card border shadow-sm' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <Avatar
                        user={{
                          avatar_url: resolveAvatarUrl(c.icon || other?.avatar_url),
                          display_name: title ?? '?',
                          status: c.type === 'dm' ? other?.status : undefined,
                        }}
                        size={46}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-sm font-semibold">{title ?? 'Ruang'}</span>
                            {isSaved && (
                              <span
                                className="font-mono text-[10px]"
                                style={{ color: 'var(--accent-primary)' }}
                              >
                                ✦
                              </span>
                            )}
                            {isMuted && <span className="text-[10px] opacity-60">🔕</span>}
                          </div>
                          {c.lastMessage && (
                            <span
                              className="shrink-0 font-mono text-[10px]"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {new Date(c.lastMessage.createdAt * 1000).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </div>

                        <div className="mt-1 flex items-center justify-between gap-2">
                          <p
                            className="truncate text-xs"
                            style={{
                              color:
                                c.unreadCount > 0
                                  ? 'var(--text-primary)'
                                  : 'var(--text-secondary)',
                              fontWeight: c.unreadCount > 0 ? 600 : 400,
                            }}
                          >
                            {c.lastMessage
                              ? c.lastMessage.deletedAt
                                ? 'Pesan dihapus'
                                : c.lastMessage.type === 'text'
                                  ? c.lastMessage.content
                                  : `[${c.lastMessage.type}]`
                              : 'Mulai percakapan...'}
                          </p>
                          {c.unreadCount > 0 && (
                            <span
                              className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-bold"
                              style={{
                                background: 'var(--accent-primary)',
                                color: 'var(--accent-contrast)',
                              }}
                            >
                              {c.unreadCount > 99 ? '99+' : c.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        )}

        {/* SPACE B: SANCTUARY SERVERS */}
        {activeSpace === 'servers' && (
          <div className="flex-1 overflow-y-auto">
            <ServersPanel
              onOpenChannel={async (convId) => {
                await loadConversations()
                setActive(convId)
                setActiveSpace('atelier')
              }}
            />
          </div>
        )}

        {/* SPACE C: FRIENDS & #NX-ID */}
        {activeSpace === 'friends' && (
          <div className="flex-1 overflow-y-auto">
            <FriendsPanel
              onSelectChat={() => {
                setActiveSpace('atelier')
              }}
            />
          </div>
        )}

        {/* Bottom Identity Bar */}
        <div className="border-t p-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="v-card flex items-center justify-between rounded-2xl border px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">{me?.display_name}</p>
              <p className="font-mono text-[10px]" style={{ color: 'var(--accent-primary)' }}>
                {me?.unique_id}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              title="Keluar Akun"
              className="rounded-xl p-2 text-rose-400 transition hover:bg-rose-500/15"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* 3. MAIN SYNTHESIZED CHAT CANVAS */}
      <main
        className={`veloura-canvas fixed inset-0 z-30 flex flex-1 flex-col transition-transform duration-300 md:static md:translate-x-0 ${
          activeId ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {activeId ? (
          <ChatView conversationId={activeId} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <div
                className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-3xl border shadow-lg"
                style={{
                  background: 'var(--bg-card)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--accent-primary)',
                }}
              >
                <Sparkles className="h-9 w-9" />
              </div>
              <h2 className="editorial-title font-display text-3xl">
                Pilih Ruang Percakapan
              </h2>
              <p
                className="mx-auto mt-2 max-w-sm text-xs leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                Pilih percakapan di bilah kiri, atau buka ruang lingkaran untuk memulai kolaborasi
                real-time dengan estetika galeri spasial.
              </p>
            </motion.div>
          </div>
        )}
      </main>

      {/* 4. RIGHT CURATED ARCHIVE & DETAILS DRAWER */}
      {activeId && activeConv && (
        <aside
          className={`glass-sidebar fixed inset-y-0 right-0 z-40 flex w-full shrink-0 flex-col border-l transition-transform duration-300 sm:w-[325px] ${
            archiveOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div
            className="flex h-[72px] shrink-0 items-center justify-between border-b px-5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span
              className="font-mono text-[10.5px] uppercase tracking-widest"
              style={{ color: 'var(--text-muted)' }}
            >
              Arsip Kurasi & Ruang
            </span>
            <button
              type="button"
              onClick={() => setArchiveOpen(false)}
              className="rounded-xl p-1.5 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <div className="flex flex-col items-center text-center">
              <Avatar
                user={{
                  avatar_url: resolveAvatarUrl(activeConv.icon || activeOther?.avatar_url),
                  display_name:
                    (activeConv.type === 'dm'
                      ? activeOther?.display_name
                      : activeConv.title) ?? '?',
                  status: activeConv.type === 'dm' ? activeOther?.status : undefined,
                }}
                size={76}
              />
              <h3 className="editorial-title mt-3 font-display text-2xl">
                {activeConv.type === 'dm'
                  ? activeOther?.display_name ?? 'Percakapan'
                  : activeConv.title ?? 'Ruang'}
              </h3>
              <p
                className="mt-0.5 font-mono text-[11px]"
                style={{ color: 'var(--accent-primary)' }}
              >
                {activeConv.type === 'dm'
                  ? `${activeConv.participants.length} Anggota • DM Terenkripsi`
                  : `${activeConv.participants.length} Anggota Ruang`}
              </p>
            </div>

            {/* Pin & Mute Controls */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => toggleSavedConv(activeConv.id)}
                className="v-card flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-semibold"
              >
                <Bookmark
                  className="h-3.5 w-3.5"
                  style={
                    savedConvIds.includes(activeConv.id)
                      ? { color: 'var(--accent-primary)', fill: 'currentColor' }
                      : undefined
                  }
                />
                <span>{savedConvIds.includes(activeConv.id) ? 'Tersimpan' : 'Simpan'}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleMutedConv(activeConv.id)}
                className="v-card flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-semibold"
              >
                <BellOff className="h-3.5 w-3.5" />
                <span>{mutedConvIds.includes(activeConv.id) ? 'Dibisukan' : 'Senyapkan'}</span>
              </button>
            </div>

            {/* Resonance Streak Card */}
            <div className="v-card space-y-2 rounded-2xl border p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Resonance Aktivitas</span>
                <span
                  className="font-mono text-xs font-bold"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  ✦ {activeMessages.length} Pesan
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, Math.max(15, activeMessages.length * 4))}%`,
                    background: 'var(--accent-primary)',
                  }}
                />
              </div>
            </div>

            {/* Subtabs: Media vs Starred */}
            <div>
              <div
                className="mb-3 flex items-center gap-2 border-b pb-2"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setArchiveTab('media')}
                  className="rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                  style={
                    archiveTab === 'media'
                      ? { background: 'var(--accent-primary)', color: 'var(--accent-contrast)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  Media ({mediaMessages.length})
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveTab('starred')}
                  className="rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                  style={
                    archiveTab === 'starred'
                      ? { background: 'var(--accent-primary)', color: 'var(--accent-contrast)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  Tersimpan ✦ ({starredMessages.length})
                </button>
              </div>

              {archiveTab === 'media' ? (
                mediaMessages.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2">
                    {mediaMessages.map((m) => (
                      <div
                        key={m.id}
                        className="aspect-square overflow-hidden rounded-2xl border p-2 text-[11px]"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <p className="truncate font-medium">{m.file?.name}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Belum ada foto dibagikan di ruang ini.
                  </p>
                )
              ) : starredMessages.length > 0 ? (
                <div className="space-y-2">
                  {starredMessages.map((m) => (
                    <div key={m.id} className="v-card rounded-2xl border p-3 text-xs">
                      <p
                        className="mb-1 font-mono text-[10px]"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        ✦ {m.senderName}
                      </p>
                      <p className="line-clamp-3">{m.content || `[${m.type}]`}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Tandai pesan dengan ikon simpan untuk mengarsipkannya di sini.
                </p>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* 5. AURA NOTE QUICK EDITOR MODAL */}
      <AnimatePresence>
        {noteModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
          >
            <div className="glass-strong w-full max-w-xs rounded-3xl border p-6 text-center shadow-2xl">
              <p
                className="font-mono text-[10px] uppercase tracking-widest"
                style={{ color: 'var(--accent-primary)' }}
              >
                Aura Note
              </p>
              <h3 className="mt-1 font-display text-2xl italic">Bagikan Jejak Pikiran</h3>
              <input
                type="text"
                maxLength={24}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Maks. 24 karakter..."
                className="v-card mt-4 w-full rounded-2xl border px-4 py-2.5 text-center text-sm font-medium focus:outline-none"
              />
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  className="v-card flex-1 rounded-2xl border py-2 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updatePref('myNote', noteDraft.trim() || '✦ Hening')
                    setNoteModalOpen(false)
                  }}
                  className="flex-1 rounded-2xl py-2 text-xs font-semibold"
                  style={{ background: 'var(--accent-primary)', color: 'var(--accent-contrast)' }}
                >
                  Simpan
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 6. SPATIAL PREFERENCES & ACCOUNT MODAL */}
      <AnimatePresence>
        {prefsOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-md sm:p-6"
            onClick={() => setPrefsOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="glass-strong flex h-[84vh] max-h-[640px] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border shadow-2xl sm:flex-row"
            >
              {/* Left Nav */}
              <div
                className="flex shrink-0 flex-col justify-between border-b p-4 sm:w-60 sm:border-r sm:border-b-0"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-sidebar)' }}
              >
                <div>
                  <div className="px-2 pb-4">
                    <p
                      className="font-mono text-[10px] uppercase tracking-widest"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      NEXUSCHAT OS
                    </p>
                    <h2 className="font-display text-2xl italic">Preferences</h2>
                  </div>

                  <div className="no-scrollbar flex gap-1.5 overflow-x-auto sm:flex-col">
                    {(
                      [
                        { id: 'canvas', label: 'Estetika Kanvas', icon: Palette },
                        { id: 'interaction', label: 'Ekspresi & Interaksi', icon: Sparkles },
                        { id: 'account', label: 'Profil & Identitas', icon: Shield },
                      ] as const
                    ).map((item) => {
                      const active = prefsTab === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setPrefsTab(item.id)}
                          className={`flex shrink-0 items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-xs ${
                            active ? 'font-semibold' : 'v-card border font-medium'
                          }`}
                          style={
                            active
                              ? {
                                  background: 'var(--accent-primary)',
                                  color: 'var(--accent-contrast)',
                                }
                              : undefined
                          }
                        >
                          <item.icon className="h-4 w-4" />
                          <span>{item.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div
                  className="hidden rounded-2xl border p-3 text-[11px] sm:block"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  <p className="font-mono font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                    SPATIAL EDITORIAL EDITION
                  </p>
                  <p className="mt-0.5">Terhubung dengan D1, R2 & WebRTC.</p>
                </div>
              </div>

              {/* Right Content */}
              <div className="flex flex-1 flex-col overflow-hidden">
                <div
                  className="flex items-center justify-between border-b px-6 py-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <h3 className="font-display text-xl italic">
                    {prefsTab === 'canvas'
                      ? 'Estetika Kanvas'
                      : prefsTab === 'interaction'
                        ? 'Ekspresi & Interaksi'
                        : 'Profil & Identitas'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setPrefsOpen(false)}
                    className="v-card flex h-8 w-8 items-center justify-center rounded-xl border"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto p-6">
                  {prefsTab === 'canvas' && (
                    <>
                      <div>
                        <p className="mb-2.5 text-xs font-semibold">Kurasi Tema Galeri</p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          {(
                            [
                              {
                                id: 'theme-obsidian',
                                name: 'Obsidian Gallery',
                                desc: 'Arang pekat & tembaga',
                                swatch: 'bg-[#0C0D10] border-[#D4A373]/60',
                                dot: 'bg-[#D4A373]',
                              },
                              {
                                id: 'theme-alabaster',
                                name: 'Alabaster Museum',
                                desc: 'Kertas linen & espresso',
                                swatch: 'bg-[#F6F4EF] border-stone-300',
                                dot: 'bg-[#A85B38]',
                              },
                              {
                                id: 'theme-celadon',
                                name: 'Celadon Silk',
                                desc: 'Botani dalam & emas',
                                swatch: 'bg-[#0F1715] border-emerald-400/50',
                                dot: 'bg-[#D4AF76]',
                              },
                            ] as const
                          ).map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setTheme(t.id)}
                              className={`v-card rounded-2xl border p-3.5 text-left transition-transform hover:scale-[1.02] ${
                                prefs.theme === t.id ? 'ring-2 ring-[#D4A373]' : ''
                              }`}
                            >
                              <div
                                className={`mb-2 flex h-10 w-full items-center justify-end rounded-xl border p-2 ${t.swatch}`}
                              >
                                <span className={`h-4 w-4 rounded-full ${t.dot}`} />
                              </div>
                              <p className="text-xs font-bold">{t.name}</p>
                              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {t.desc}
                              </p>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="v-card rounded-2xl border p-4">
                          <p className="mb-2 text-xs font-semibold">Kepadatan Gelembung</p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setDensity('comfortable')}
                              className="flex-1 rounded-xl py-2 text-xs font-semibold"
                              style={
                                prefs.density === 'comfortable'
                                  ? {
                                      background: 'var(--accent-primary)',
                                      color: 'var(--accent-contrast)',
                                    }
                                  : undefined
                              }
                            >
                              Nyaman
                            </button>
                            <button
                              type="button"
                              onClick={() => setDensity('compact')}
                              className="flex-1 rounded-xl py-2 text-xs font-semibold"
                              style={
                                prefs.density === 'compact'
                                  ? {
                                      background: 'var(--accent-primary)',
                                      color: 'var(--accent-contrast)',
                                    }
                                  : undefined
                              }
                            >
                              Ringkas
                            </button>
                          </div>
                        </div>

                        <div className="v-card flex items-center justify-between rounded-2xl border p-4">
                          <div>
                            <p className="text-xs font-semibold">Tipografi Tajuk Serif</p>
                            <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              Instrument Serif editorial
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={prefs.serifHeader}
                            onChange={(e) => updatePref('serifHeader', e.target.checked)}
                            className="h-5 w-5 cursor-pointer accent-amber-500"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {prefsTab === 'interaction' && (
                    <>
                      <div className="v-card space-y-3 rounded-2xl border p-4">
                        <div>
                          <p className="text-sm font-semibold">Reaksi Ketuk Ganda (Double-Tap)</p>
                          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            Emoji yang dikirim otomatis saat Anda mengetuk gelembung pesan 2 kali.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {['❤️', '🔥', '✨', '🖤', '👏', '👍'].map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => updatePref('doubleTapReaction', em)}
                              className={`rounded-2xl border px-4 py-2 text-lg ${
                                prefs.doubleTapReaction === em ? 'ring-2 ring-[#D4A373]' : ''
                              }`}
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="v-card flex items-center justify-between rounded-2xl border p-4">
                        <div>
                          <p className="text-sm font-semibold">Lencana Resonance Streak (✦)</p>
                          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            Tampilkan penghitung ritme percakapan di tajuk obrolan.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={prefs.showStreak}
                          onChange={(e) => updatePref('showStreak', e.target.checked)}
                          className="h-5 w-5 cursor-pointer accent-amber-500"
                        />
                      </div>
                    </>
                  )}

                  {prefsTab === 'account' && (
                    <form onSubmit={handleSaveProfile} className="space-y-4">
                      <div>
                        <label className="mb-1 block text-xs font-medium">Nama Tampilan</label>
                        <input
                          className="input-glass"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          required
                          maxLength={50}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Bio Singkat</label>
                        <textarea
                          className="input-glass resize-none"
                          rows={3}
                          value={bio}
                          onChange={(e) => setBio(e.target.value)}
                          maxLength={280}
                        />
                      </div>
                      <div className="v-card rounded-2xl border p-3">
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Unique ID Permanen
                        </p>
                        <p
                          className="font-mono text-sm font-semibold"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          {me?.unique_id}
                        </p>
                      </div>
                      <button type="submit" disabled={savingProfile} className="btn-neon w-full">
                        {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <CallOverlay />
    </div>
  )
}

export function Loader() {
  return (
    <div className="veloura-canvas flex h-screen items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin" style={{ color: 'var(--accent-primary)' }} />
    </div>
  )
}

export function useMe() {
  return useAuth((s) => s.me)
}

export { api }
