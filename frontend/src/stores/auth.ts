import { create } from 'zustand'
import { api } from '@/lib/api'

export type Me = {
  id: string
  unique_id: string
  display_name: string
  avatar_url: string | null
  bio: string | null
  email?: string
  status: 'online' | 'idle' | 'dnd' | 'offline'
}

type AuthState = {
  me: Me | null
  loading: boolean
  init: () => Promise<void>
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, displayName: string) => Promise<void>
  logout: () => Promise<void>
  setMe: (me: Me | null) => void
}

export const useAuth = create<AuthState>((set) => ({
  me: null,
  loading: true,
  async init() {
    try {
      const data = await api<{ user: Me }>('/api/users/me')
      set({ me: data.user, loading: false })
    } catch {
      set({ me: null, loading: false })
    }
  },
  async login(email, password) {
    const data = await api<{ token: string; user: Me }>('/api/auth/login', {
      method: 'POST',
      json: { email, password },
    })
    localStorage.setItem('nx_token', data.token)
    set({ me: data.user })
  },
  async register(email, password, displayName) {
    const data = await api<{ token: string; user: Me }>('/api/auth/register', {
      method: 'POST',
      json: { email, password, display_name: displayName },
    })
    localStorage.setItem('nx_token', data.token)
    set({ me: data.user })
  },
  async logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined)
    localStorage.removeItem('nx_token')
    set({ me: null })
  },
  setMe(me) {
    set({ me })
  },
}))
