import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { MessageCircle, Send, Phone, Video, Smile, Paperclip, Mic, X, Reply, Pencil, Trash2, Check } from 'lucide-react'
import { fileUrl } from '@/lib/api'
import { useAuth } from '@/stores/auth'
import { useChat } from '@/stores/chat'
import type { SerializedMessage, PublicUser } from '@/lib/types'
import { Avatar, statusColor } from '@/pages/FriendsPanel'
import { useCall } from '@/stores/call'

const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥']

export default function ChatView({ conversationId }: { conversationId: string }) {
  const me = useAuth((s) => s.me)
  const { messages, sendMessage, editMessage, deleteMessage, react, markRead, typing } = useChat()
  const [draft, setDraft] = useState('')
  const [replyTo, setReplyTo] = useState<SerializedMessage | null>(null)
  const [editing, setEditing] = useState<SerializedMessage | null>(null)
  const [uploading, setUploading] = useState(false)
  const [recording, setRecording] = useState(false)
  const [showReactionFor, setShowReactionFor] = useState<string | null>(null)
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
      await sendMessage(conversationId, { type: 'text', content: draft, reply_to_id: replyTo?.id ?? null })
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

  const title = conv?.type === 'dm' ? (other?.display_name ?? 'Chat') : (conv?.title ?? 'Grup')

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="glass-strong flex items-center gap-3 border-b border-white/10 px-4 py-3">
        {other ? (
          <Avatar user={other} size={40} />
        ) : (
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-neon-blue to-neon-purple text-white font-bold">
            {(title ?? '?').charAt(0)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-white">{title}</div>
          {other?.status && (
            <div className="flex items-center gap-1.5 text-xs">
              <span className="h-2 w-2 rounded-full" style={{ background: statusColor(other.status) }} />
              <span className="capitalize text-slate-400">{other.status === 'dnd' ? 'Do Not Disturb' : other.status}</span>
            </div>
          )}
        </div>
        <button onClick={() => callStarter(false)} className="btn-ghost" title="Voice call">
          <Phone className="h-5 w-5" />
        </button>
        <button onClick={() => callStarter(true)} className="btn-ghost" title="Video call">
          <Video className="h-5 w-5" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {list.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <MessageCircle className="mb-3 h-12 w-12 text-slate-700" />
            <p className="text-sm text-slate-500">Belum ada pesan. Kirim yang pertama!</p>
          </div>
        )}
        {list.map((msg, i) => {
          const mine = msg.senderId === me?.id
          const prev = list[i - 1]
          const showAvatar = !prev || prev.senderId !== msg.senderId
          return (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className={`group mb-1.5 flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}
            >
              <div className="w-8 shrink-0">{showAvatar && !mine && <Avatar user={{ avatar_url: msg.senderAvatar, display_name: msg.senderName }} size={32} />}</div>
              <div className={`max-w-[70%] ${mine ? 'items-end text-right' : ''}`}>
                {showAvatar && !mine && <div className="mb-0.5 text-xs font-semibold text-slate-400">{msg.senderName}</div>}
                {msg.replyPreview && (
                  <div className={`mb-1 rounded-lg border-l-2 border-neon-blue/50 bg-white/5 px-2 py-1 text-xs text-slate-400 ${mine ? 'text-right' : ''}`}>
                    <Reply className="mr-1 inline h-3 w-3" />
                    {msg.replyPreview}
                  </div>
                )}
                <div
                  className={`relative inline-block rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                    mine
                      ? 'bg-gradient-to-br from-neon-blue/25 to-neon-purple/25 text-white shadow-neon-sm'
                      : 'glass text-slate-200'
                  } ${msg.deletedAt ? 'italic text-slate-500' : ''}`}
                >
                  {msg.deletedAt ? (
                    <span>Pesan dihapus</span>
                  ) : msg.type === 'image' && msg.file ? (
                    <img src={fileUrl(msg.file.id)} alt={msg.file.name} className="max-h-64 rounded-lg" loading="lazy" />
                  ) : msg.type === 'video' && msg.file ? (
                    <video src={fileUrl(msg.file.id)} controls className="max-h-64 rounded-lg" />
                  ) : msg.type === 'voice' && msg.file ? (
                    <audio src={fileUrl(msg.file.id)} controls className="max-w-[240px]" />
                  ) : msg.file ? (
                    <a href={fileUrl(msg.file.id)} download={msg.file.name} className="flex items-center gap-2 text-neon-blue hover:underline">
                      <Paperclip className="h-4 w-4" /> {msg.file.name}
                    </a>
                  ) : (
                    <span className="whitespace-pre-wrap break-words">{msg.content}</span>
                  )}

                  {msg.reactions.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {msg.reactions.map((r) => (
                        <button
                          key={r.emoji}
                          onClick={() => void react(msg.id, r.emoji)}
                          className="rounded-full bg-white/10 px-1.5 py-0.5 text-xs hover:bg-white/20"
                        >
                          {r.emoji}
                        </button>
                      ))}
                    </div>
                  )}

                  <span className="ml-2 align-bottom text-[10px] text-slate-500">
                    {msg.editedAt ? 'diedit · ' : ''}
                    {new Date(msg.createdAt * 1000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                {/* Actions */}
                {showReactionFor === msg.id ? (
                  <div className="glass mt-1 inline-flex gap-1 rounded-full px-2 py-1">
                    {REACTIONS.map((e) => (
                      <button
                        key={e}
                        onClick={() => {
                          void react(msg.id, e)
                          setShowReactionFor(null)
                        }}
                        className="rounded-full p-1 text-sm hover:bg-white/10"
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className={`mt-0.5 flex gap-1 opacity-0 transition group-hover:opacity-100 ${mine ? 'justify-end' : ''}`}>
                    <button onClick={() => setShowReactionFor(msg.id)} className="btn-ghost p-1">
                      <Smile className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setReplyTo(msg)
                        setEditing(null)
                      }}
                      className="btn-ghost p-1"
                    >
                      <Reply className="h-3.5 w-3.5" />
                    </button>
                    {mine && !msg.deletedAt && (
                      <>
                        <button
                          onClick={() => {
                            setEditing(msg)
                            setDraft(msg.content)
                            setReplyTo(null)
                          }}
                          className="btn-ghost p-1"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => void deleteMessage(msg.id)} className="btn-ghost p-1 text-red-400">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )
        })}
        {isTyping && (
          <div className="flex items-center gap-2 pl-10 text-xs text-slate-500">
            <span className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.2, delay: i * 0.2 }} className="h-1.5 w-1.5 rounded-full bg-neon-blue" />
              ))}
            </span>
            mengetik...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Reply / Edit preview */}
      <AnimatePresence>
        {(replyTo || editing) && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="glass-strong border-t border-white/10 px-4 py-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>
                {editing ? 'Mengedit pesan' : `Membalas ${replyTo?.senderName}`}
              </span>
              <button
                onClick={() => {
                  setReplyTo(null)
                  setEditing(null)
                  setDraft('')
                }}
                className="btn-ghost p-1"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Composer */}
      <div className="glass-strong border-t border-white/10 p-3">
        <div className="flex items-end gap-2">
          <label className="btn-ghost cursor-pointer p-2" title="Kirim file">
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
          <button onClick={() => void toggleRecording()} className={`btn-ghost p-2 ${recording ? 'text-red-400' : ''}`} title="Voice note">
            {recording ? <Check className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>
          <textarea
            className="input-glass max-h-32 min-h-[42px] flex-1 resize-none"
            placeholder="Tulis pesan..."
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
          <button onClick={() => void submit()} disabled={!draft.trim()} className="btn-neon p-2.5">
            <Send className="h-4 w-4" />
          </button>
        </div>
        {uploading && <div className="mt-2 text-xs text-neon-blue">Mengunggah...</div>}
      </div>
    </div>
  )
}

export type { PublicUser }
