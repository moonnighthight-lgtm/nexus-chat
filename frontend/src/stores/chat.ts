import { create } from 'zustand'
import { api } from '@/lib/api'
import type { SerializedMessage } from '@/lib/types'

export type Conversation = {
  id: string
  type: 'dm' | 'group' | 'server'
  title: string | null
  icon: string | null
  participants: { id: string; display_name: string; avatar_url: string | null; status: string }[]
  lastMessage: SerializedMessage | null
  unreadCount: number
}

type ChatState = {
  conversations: Conversation[]
  activeId: string | null
  messages: Record<string, SerializedMessage[]>
  typing: Record<string, number>
  loadConversations: () => Promise<void>
  setActive: (id: string | null) => void
  loadMessages: (conversationId: string) => Promise<void>
  sendMessage: (
    conversationId: string,
    payload: { type?: string; content?: string; reply_to_id?: string | null; file_id?: string | null }
  ) => Promise<void>
  editMessage: (messageId: string, content: string) => Promise<void>
  deleteMessage: (messageId: string) => Promise<void>
  react: (messageId: string, emoji: string) => Promise<void>
  markRead: (conversationId: string) => Promise<void>
  handleEvent: (data: { type: string; [k: string]: unknown }) => void
  setTyping: (conversationId: string) => void
}

export const useChat = create<ChatState>((set, get) => ({
  conversations: [],
  activeId: null,
  messages: {},
  typing: {},

  async loadConversations() {
    const data = await api<{ conversations: Conversation[] }>('/api/chat/conversations')
    set({ conversations: data.conversations })
  },

  setActive(id) {
    set({ activeId: id })
  },

  async loadMessages(conversationId) {
    const data = await api<{ messages: SerializedMessage[] }>(
      `/api/chat/conversations/${conversationId}/messages`
    )
    set((s) => ({ messages: { ...s.messages, [conversationId]: data.messages } }))
  },

  async sendMessage(conversationId, payload) {
    const res = await api<{ message: SerializedMessage }>(
      `/api/chat/conversations/${conversationId}/messages`,
      { method: 'POST', json: payload }
    )
    // Instant untuk pengirim (optimistic dari response API)
    if (res.message) {
      const list = get().messages[conversationId] ?? []
      if (!list.some((m) => m.id === res.message.id)) {
        set((s) => ({
          messages: {
            ...s.messages,
            [conversationId]: [...(s.messages[conversationId] ?? []), res.message],
          },
        }))
      }
      void get().loadConversations()
    }
  },

  async editMessage(messageId, content) {
    const res = await api<{ message: SerializedMessage }>(`/api/chat/messages/${messageId}`, {
      method: 'PATCH',
      json: { content },
    })
    if (res.message) {
      const convId = res.message.conversationId
      const list = get().messages[convId] ?? []
      set((s) => ({
        messages: {
          ...s.messages,
          [convId]: list.map((m) => (m.id === res.message.id ? res.message : m)),
        },
      }))
    }
  },

  async deleteMessage(messageId) {
    // cari conversationId dari state lokal dulu
    const state = get()
    let convId: string | null = null
    for (const [cid, list] of Object.entries(state.messages)) {
      if (list.some((m) => m.id === messageId)) {
        convId = cid
        break
      }
    }
    await api(`/api/chat/messages/${messageId}`, { method: 'DELETE' })
    if (convId) {
      const list = get().messages[convId] ?? []
      set((s) => ({
        messages: {
          ...s.messages,
          [convId!]: list.map((m) =>
            m.id === messageId ? { ...m, deletedAt: Date.now() / 1000, content: '' } : m
          ),
        },
      }))
    }
  },

  async react(messageId, emoji) {
    await api(`/api/chat/messages/${messageId}/react`, { method: 'POST', json: { emoji } })
  },

  async markRead(conversationId) {
    await api(`/api/chat/conversations/${conversationId}/read`, { method: 'POST' }).catch(
      () => undefined
    )
  },

  setTyping(conversationId) {
    set((s) => ({ typing: { ...s.typing, [conversationId]: Date.now() } }))
  },

  handleEvent(data) {
    const state = get()
    if (data.type === 'message' && data.message) {
      const msg = data.message as SerializedMessage
      const list = state.messages[msg.conversationId] ?? []
      if (!list.some((m) => m.id === msg.id)) {
        set((s) => ({
          messages: { ...s.messages, [msg.conversationId]: [...list, msg] },
        }))
      }
      void state.loadConversations()
    }
    if (data.type === 'message_updated' && data.message) {
      const msg = data.message as SerializedMessage
      const list = state.messages[msg.conversationId] ?? []
      set((s) => ({
        messages: {
          ...s.messages,
          [msg.conversationId]: list.map((m) => (m.id === msg.id ? msg : m)),
        },
      }))
    }
    if (data.type === 'message_deleted') {
      const { conversationId, messageId } = data as unknown as {
        conversationId: string
        messageId: string
      }
      const list = state.messages[conversationId] ?? []
      set((s) => ({
        messages: {
          ...s.messages,
          [conversationId]: list.map((m) =>
            m.id === messageId ? { ...m, deletedAt: Date.now() / 1000, content: '' } : m
          ),
        },
      }))
    }
    if (data.type === 'reaction') {
      const { conversationId, messageId, emojis } = data as unknown as {
        conversationId: string
        messageId: string
        emojis: string[]
      }
      const list = state.messages[conversationId] ?? []
      set((s) => ({
        messages: {
          ...s.messages,
          [conversationId]: list.map((m) =>
            m.id === messageId
              ? { ...m, reactions: emojis.map((e) => ({ emoji: e, users: [] })) }
              : m
          ),
        },
      }))
    }
    if (data.type === 'typing') {
      const { conversationId } = data as unknown as { conversationId: string }
      state.setTyping(conversationId)
    }
  },
}))
