import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  MessageCircle,
  Send,
  Phone,
  Video,
  Smile,
  Paperclip,
  Mic,
  X,
  Reply,
  Pencil,
  Trash2,
  Check,
  Sparkles,
  PanelRight,
  Bookmark,
  ArrowLeft,
  Moon,
} from 'lucide-react'
import { fileUrl, resolveAvatarUrl } from '@/lib/api'
import { useAuth } from '@/stores/auth'
import { useChat } from '@/stores/chat'
import { useUI } from '@/stores/ui'
import type { SerializedMessage, PublicUser } from '@/lib/types'
import { Avatar, statusColor } from '@/pages/FriendsPanel'
import { useCall } from '@/stores/call'

const REACTIONS = ['❤️', '✦', '🔥', '✨', '😂', '👍']

export default function ChatView({ conversationId }: { conversationId: string }) {
  const me = useAuth((s) => s.me)
  const {
    messages,
    sendMessage,
    editMessage,
    deleteMessage,
    react,
    markRead,
    typing,
    setActive,
  } = useChat()
  const {
    prefs,
    vanishMode,
    toggleVanishMode,
    archiveOpen,
    setArchiveOpen,
    starredMsgIds,
    toggleStarredMsg,
  } = useUI()

  const [draft, setDraft] = useState('')
  const [replyTo, setReplyTo] = useState<SerializedMessage | null>(null)
  const [editing, setEditing] = useState<SerializedMessage | null>(null)
  const [uploading, setUploading] = useState(false)
  const [recording, setRecording] = useState(false)
  const [showReactionFor, setShowReactionFor] = useState<string | null>(null)
  const [burstMsgId, setBurstMsgId] = useState<string | null>(null)
  const mediaRecorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const bottomRef = useRef<HTMLDivElement>(null)
  const startCall = useCall((s) => s.startCall)

  const list = messages[conversationId] ?? []
  const conv = useChat((s) => s.conversations.find((c) => c.id === conversationId))
  const other = conv?.participants.find((p) => p.id !== me?.id) ?? conv?.participants[0]
  const isTyping = typing[conversationId] && Date.now() - (typing[conversationId] ?? 0) < 3000

  useEffect(() => {
    void markRead(conversationId)
  }, [conversationId, markRead])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [list.length])

  async function submit() {
    if (!draft.trim() && !uploading) return
    if (editing) {
      await editMessage(editing.id, draft)
      setEditing(null)
    } else {
      await sendMessage(conversationId, {
        type: 'text',
        content: draft,
        reply_to_id: replyTo?.id ?? null,
      })
    }
    setDraft('')
    setReplyTo(null)
  }

  async function upload(file: File, type: 'image' | 'video' | 'file' | 'voice') {
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const token = localStorage.getItem('nx_token')
      const res = await fetch('/api/files', {
        method: 'POST',
        body: form,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        credentials: 'include',
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error ?? 'Upload gagal')
      }
      const { file: uploaded } = (await res.json()) as { file: { id: string } }
      await sendMessage(conversationId, { type, content: file.name, file_id: uploaded.id })
    } finally {
      setUploading(false)
    }
  }

  async function toggleRecording() {
    if (!recording) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream)
      chunks.current = []
      rec.ondataavailable = (e) => chunks.current.push(e.data)
      rec.onstop = () => {
        const blob = new Blob(chunks.current, { type: 'audio/webm' })
        void upload(new File([blob], 'voice-note.webm', { type: 'audio/webm' }), 'voice')
        stream.getTracks().forEach((t) => t.stop())
      }
      rec.start()
      mediaRecorder.current = rec
      setRecording(true)
    } else {
      mediaRecorder.current?.stop()
      setRecording(false)
    }
  }

  async function callStarter(video: boolean) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video })
      startCall(conversationId, video, stream)
    } catch {
      alert('Tidak bisa mengakses kamera/mikrofon')
    }
  }

  function handleDoubleTap(msg: SerializedMessage) {
    if (msg.deletedAt) return
    setBurstMsgId(msg.id)
    setTimeout(() => setBurstMsgId(null), 700)
    void react(msg.id, prefs.doubleTapReaction)
  }

  const title = conv?.type === 'dm' ? (other?.display_name ?? 'Chat') : (conv?.title ?? 'Grup')

  return (
    <div className="flex h-full flex-col">
      {/* Editorial Glass Header */}
      <header className="glass z-10 flex h-[72px] shrink-0 items-center justify-between border-b px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setActive(null)}
            className="v-card flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border md:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          {other ? (
            <Avatar
              user={{ ...other, avatar_url: resolveAvatarUrl(other.avatar_url) }}
              size={40}
            />
          ) : (
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl font-display text-xl italic font-bold"
              style={{ background: 'rgba(212,163,115,0.18)', color: 'var(--accent-primary)' }}
            >
              {(title ?? '?').charAt(0)}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="editorial-title truncate font-display text-xl sm:text-2xl">
                {title}
              </h2>
              {prefs.showStreak && list.length > 0 && (
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-primary)' }}
                >
                  ✦ {list.length}
                </span>
              )}
            </div>

            {other?.status && (
              <div className="flex items-center gap-1.5 text-xs">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: statusColor(other.status) }}
                />
                <span className="capitalize" style={{ color: 'var(--text-secondary)' }}>
                  {other.status === 'dnd' ? 'Do Not Disturb' : other.status} • Enkripsi End-to-End
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={toggleVanishMode}
            title="Vanish Mode — Atmosfer Pesan Sementara"
            className="v-card flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-transform hover:scale-105"
          >
            <Sparkles className="h-3.5 w-3.5 text-purple-400" />
            <span className="hidden lg:inline">Vanish</span>
          </button>

          <button
            type="button"
            onClick={() => void callStarter(false)}
            className="v-card flex h-9 w-9 items-center justify-center rounded-xl border transition-transform hover:scale-105"
            title="Panggilan Suara"
          >
            <Phone className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => void callStarter(true)}
            className="v-card flex h-9 w-9 items-center justify-center rounded-xl border transition-transform hover:scale-105"
            title="Panggilan Video"
          >
            <Video className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setArchiveOpen(!archiveOpen)}
            title="Arsip Kurasi & Detail"
            className="flex h-9 w-9 items-center justify-center rounded-xl shadow-xs transition-transform hover:scale-105"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-contrast)' }}
          >
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Vanish Mode Banner */}
      {vanishMode && (
        <div className="flex items-center justify-center gap-2 border-b border-purple-500/30 bg-purple-950/85 px-4 py-1.5 text-center text-[11px] font-medium text-purple-200 backdrop-blur-md">
          <Moon className="h-3.5 w-3.5 text-purple-300" />
          <span>Atmosfer Vanish Mode Aktif — Tampilan kontras gelap untuk percakapan privat.</span>
        </div>
      )}

      {/* Message Stream */}
      <div
        className="flex flex-1 flex-col overflow-y-auto px-4 py-6 sm:px-8 lg:px-14"
        style={{ gap: 'var(--stream-gap)' }}
      >
        <div className="flex justify-center">
          <span
            className="v-card rounded-full border px-3.5 py-1 font-mono text-[10px] uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            NEXUSCHAT • Ruang Percakapan Terenkripsi
          </span>
        </div>

        {list.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <MessageCircle className="mb-3 h-11 w-11 opacity-25" />
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Belum ada pesan. Mulailah percakapan pertama Anda.
            </p>
          </div>
        )}

        {list.map((msg, i) => {
          const mine = msg.senderId === me?.id
          const prev = list[i - 1]
          const showAvatar = !prev || prev.senderId !== msg.senderId
          const isStarred = starredMsgIds.includes(msg.id)

          return (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className={`group flex flex-col ${mine ? 'items-end' : 'items-start'}`}
            >
              {showAvatar && !mine && conv?.type !== 'dm' && (
                <div className="mb-1 ml-10 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {msg.senderName}
                </div>
              )}

              <div
                className={`flex max-w-[88%] items-end gap-2 sm:max-w-[74%] lg:max-w-[65%] ${
                  mine ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                {!mine && (
                  <div className="w-8 shrink-0">
                    {showAvatar && (
                      <Avatar
                        user={{
                          avatar_url: resolveAvatarUrl(msg.senderAvatar),
                          display_name: msg.senderName,
                        }}
                        size={32}
                      />
                    )}
                  </div>
                )}

                <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                  <div
                    onDoubleClick={() => handleDoubleTap(msg)}
                    className={`relative cursor-pointer text-sm leading-relaxed shadow-xs ${
                      mine ? 'bubble-me' : 'bubble-them'
                    } ${msg.deletedAt ? 'italic opacity-60' : ''}`}
                  >
                    {burstMsgId === msg.id && (
                      <motion.div
                        initial={{ scale: 0.3, opacity: 0 }}
                        animate={{ scale: 1.35, opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="pointer-events-none absolute inset-0 flex items-center justify-center text-3xl"
                      >
                        {prefs.doubleTapReaction}
                      </motion.div>
                    )}

                    {msg.replyPreview && (
                      <div
                        className="mb-2 rounded-xl border-l-2 bg-black/15 px-2.5 py-1 text-xs"
                        style={{ borderColor: 'var(--accent-primary)' }}
                      >
                        <Reply className="mr-1 inline h-3 w-3" />
                        <span className="opacity-80">{msg.replyPreview}</span>
                      </div>
                    )}

                    {msg.deletedAt ? (
                      <span>Pesan dihapus</span>
                    ) : msg.type === 'image' && msg.file ? (
                      <img
                        src={fileUrl(msg.file.id)}
                        alt={msg.file.name}
                        className="max-h-72 rounded-xl object-cover"
                        loading="lazy"
                      />
                    ) : msg.type === 'video' && msg.file ? (
                      <video src={fileUrl(msg.file.id)} controls className="max-h-72 rounded-xl" />
                    ) : msg.type === 'voice' && msg.file ? (
                      <audio src={fileUrl(msg.file.id)} controls className="max-w-[240px]" />
                    ) : msg.file ? (
                      <a
                        href={fileUrl(msg.file.id)}
                        download={msg.file.name}
                        className="flex items-center gap-2 font-medium underline"
                      >
                        <Paperclip className="h-4 w-4" /> {msg.file.name}
                      </a>
                    ) : (
                      <span className="whitespace-pre-wrap break-words">{msg.content}</span>
                    )}

                    <div className="mt-1.5 flex items-center justify-end gap-1.5 font-mono text-[9.5px] opacity-65">
                      {isStarred && <span>✦</span>}
                      <span>{msg.editedAt ? 'diedit · ' : ''}</span>
                      <span>
                        {new Date(msg.createdAt * 1000).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>

                  {/* Reactions */}
                  {msg.reactions.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {msg.reactions.map((r) => (
                        <button
                          key={r.emoji}
                          type="button"
                          onClick={() => void react(msg.id, r.emoji)}
                          className="v-card inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs shadow-2xs transition-transform hover:scale-105"
                        >
                          <span>{r.emoji}</span>
                          {r.users?.length > 0 && (
                            <span className="font-mono text-[9.5px] opacity-75">
                              {r.users.length}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Floating Action Pill */}
                  {showReactionFor === msg.id ? (
                    <div className="v-card mt-1 inline-flex gap-1 rounded-full border px-2 py-1 shadow-md">
                      {REACTIONS.map((e) => (
                        <button
                          key={e}
                          type="button"
                          onClick={() => {
                            void react(msg.id, e)
                            setShowReactionFor(null)
                          }}
                          className="rounded-full p-1 text-sm transition-transform hover:scale-125"
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div
                      className={`mt-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 ${
                        mine ? 'justify-end' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setShowReactionFor(msg.id)}
                        className="btn-ghost p-1"
                        title="Reaksi"
                      >
                        <Smile className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo(msg)
                          setEditing(null)
                        }}
                        className="btn-ghost p-1"
                        title="Balas"
                      >
                        <Reply className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStarredMsg(msg.id)}
                        className="btn-ghost p-1"
                        title="Simpan ke Arsip"
                      >
                        <Bookmark
                          className="h-3.5 w-3.5"
                          style={isStarred ? { color: 'var(--accent-primary)', fill: 'currentColor' } : undefined}
                        />
                      </button>
                      {mine && !msg.deletedAt && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(msg)
                              setDraft(msg.content)
                              setReplyTo(null)
                            }}
                            className="btn-ghost p-1"
                            title="Edit"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteMessage(msg.id)}
                            className="btn-ghost p-1 text-rose-400"
                            title="Hapus"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )
        })}

        {isTyping && (
          <div className="flex items-center gap-2 pl-10 text-xs" style={{ color: 'var(--text-secondary)' }}>
            <span className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ repeat: Infinity, duration: 1.2, delay: i * 0.2 }}
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: 'var(--accent-primary)' }}
                />
              ))}
            </span>
            <span className="font-display italic text-sm">sedang merangkai pesan...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Floating Spatial Composer */}
      <div className="z-10 px-4 pb-4 pt-1 sm:px-8 lg:px-14">
        <div className="glass-strong mx-auto max-w-4xl rounded-3xl border shadow-xl">
          <AnimatePresence>
            {(replyTo || editing) && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="flex items-center justify-between border-b px-4 py-2 text-xs"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  {editing ? 'Mengedit pesan' : `Membalas ${replyTo?.senderName}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(null)
                    setEditing(null)
                    setDraft('')
                  }}
                  className="rounded-lg p-1 hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-end gap-2 p-2.5 sm:p-3">
            <label
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-2xl transition-colors hover:bg-white/10"
              title="Lampirkan Gambar, Video, atau Dokumen"
            >
              <Paperclip className="h-5 w-5" />
              <input
                type="file"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) {
                    const isImage = f.type.startsWith('image/')
                    const isVideo = f.type.startsWith('video/')
                    void upload(f, isImage ? 'image' : isVideo ? 'video' : 'file')
                  }
                  e.target.value = ''
                }}
              />
            </label>

            <button
              type="button"
              onClick={() => void toggleRecording()}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition-colors hover:bg-white/10 ${
                recording ? 'text-rose-400' : ''
              }`}
              title="Rekam Catatan Suara"
            >
              {recording ? <Check className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>

            <textarea
              className="max-h-32 min-h-[42px] flex-1 resize-none bg-transparent py-2.5 px-1 text-sm leading-relaxed focus:outline-none"
              placeholder="Tulis pesan... (Ketuk 2x gelembung untuk reaksi cepat)"
              value={draft}
              rows={1}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void submit()
                }
              }}
            />

            <button
              type="button"
              onClick={() => void submit()}
              disabled={!draft.trim()}
              className="btn-neon h-10 rounded-2xl px-4 text-xs"
            >
              <span className="hidden sm:inline">Kirim</span>
              <Send className="h-4 w-4" />
            </button>
          </div>
          {uploading && (
            <div
              className="px-4 pb-2.5 font-mono text-[11px]"
              style={{ color: 'var(--accent-primary)' }}
            >
              Mengunggah lampiran ke R2...
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export type { PublicUser }
