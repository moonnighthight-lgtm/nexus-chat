import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { MessageCircle, Loader2 } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth } from '@/stores/auth'
import { useChat } from '@/stores/chat'
import { Avatar } from '@/pages/FriendsPanel'
import ChatView from '@/pages/ChatView'
import ProfileSidebar from '@/pages/ProfileSidebar'
import CallOverlay from '@/pages/CallOverlay'
import { useRealtime } from '@/hooks/useRealtime'

export default function MainApp() {
  useRealtime()
  const { loadConversations, conversations, activeId, setActive, loadMessages, messages } = useChat()
  const [loading, setLoading] = useState(true)
  const [mobileSidebar, setMobileSidebar] = useState(true)

  useEffect(() => {
    void (async () => {
      await loadConversations()
      setLoading(false)
    })()
  }, [loadConversations])

  useEffect(() => {
    if (activeId && !messages[activeId]) void loadMessages(activeId)
  }, [activeId, messages, loadMessages])

  async function openConversation(id: string) {
    setActive(id)
    setMobileSidebar(false)
    if (!messages[id]) await loadMessages(id)
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Desktop sidebar */}
      <div className="hidden lg:block">
        <ProfileSidebar />
      </div>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileSidebar && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/60 lg:hidden"
            onClick={() => setMobileSidebar(false)}
          >
            <motion.div
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="h-full w-72"
              onClick={(e) => e.stopPropagation()}
            >
              <ProfileSidebar onCloseMobile={() => setMobileSidebar(false)} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Conversation list */}
      <div className="glass-strong flex w-full flex-col border-r border-white/10 sm:w-80 lg:w-96">
        <div className="flex items-center gap-3 border-b border-white/10 p-4">
          <button onClick={() => setMobileSidebar(true)} className="btn-ghost p-1.5 lg:hidden">
            <MessageCircle className="h-5 w-5" />
          </button>
          <h2 className="flex-1 font-display text-lg font-bold text-white">Percakapan</h2>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {loading ? (
            <div className="space-y-2 p-2">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="skeleton h-16" />
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <MessageCircle className="mb-3 h-10 w-10 text-slate-700" />
              <p className="text-sm text-slate-500">Belum ada percakapan. Tambahkan teman dulu di panel kiri.</p>
            </div>
          ) : (
            conversations.map((c, i) => (
              <motion.button
                key={c.id}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                onClick={() => void openConversation(c.id)}
                className={`mb-1 flex w-full items-center gap-3 rounded-xl p-3 text-left transition ${
                  activeId === c.id ? 'bg-neon-blue/15 shadow-neon-sm' : 'hover:bg-white/5'
                }`}
              >
                <Avatar user={{ avatar_url: c.icon, display_name: c.title ?? '?' }} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-white">{c.title ?? 'Tanpa nama'}</span>
                    {c.lastMessage && (
                      <span className="shrink-0 text-[10px] text-slate-500">
                        {new Date(c.lastMessage.createdAt * 1000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-slate-400">
                      {c.lastMessage ? (c.lastMessage.type === 'text' ? c.lastMessage.content : `[${c.lastMessage.type}]`) : 'Belum ada pesan'}
                    </span>
                    {c.unreadCount > 0 && (
                      <span className="shrink-0 rounded-full bg-neon-blue px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {c.unreadCount > 99 ? '99+' : c.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </motion.button>
            ))
          )}
        </div>
      </div>

      {/* Chat area */}
      <div className="hidden flex-1 lg:block">
        {activeId ? (
          <ChatView conversationId={activeId} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center">
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
              <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-neon-blue/20 to-neon-purple/20">
                <MessageCircle className="h-10 w-10 text-neon-blue" />
              </div>
              <h3 className="font-display text-xl font-bold text-white">Pilih percakapan</h3>
              <p className="mt-1 text-sm text-slate-500">Pilih chat di kiri untuk mulai bercakap-cakap</p>
            </motion.div>
          </div>
        )}
      </div>

      {/* Mobile: fullscreen chat */}
      <AnimatePresence>
        {activeId && (
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="fixed inset-0 z-30 bg-bg lg:hidden"
          >
            <ChatView conversationId={activeId} />
          </motion.div>
        )}
      </AnimatePresence>

      <CallOverlay />
    </div>
  )
}

export function Loader() {
  return (
    <div className="flex h-screen items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-neon-blue" />
    </div>
  )
}

export function useMe() {
  return useAuth((s) => s.me)
}

export { api }
