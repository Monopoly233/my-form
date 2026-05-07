import { create } from 'zustand'
import type { User } from '@my-forum/shared'
import { api } from '../lib/api'

type AuthStore = {
  user: User | null
  token: string | null
  loading: boolean
  login: (email: string, password: string, turnstileToken: string) => Promise<void>
  register: (email: string, username: string, password: string, turnstileToken: string) => Promise<void>
  logout: () => void
  fetchMe: () => Promise<void>
}

export const useAuth = create<AuthStore>((set) => ({
  user: null,
  token: localStorage.getItem('token'),
  loading: false,

  login: async (email, password, turnstileToken) => {
    const res = await api.post<{ user: User; token: string }>('/auth/login', { email, password, turnstileToken })
    localStorage.setItem('token', res.token)
    set({ user: res.user, token: res.token })
  },

  register: async (email, username, password, turnstileToken) => {
    const res = await api.post<{ user: User; token: string }>('/auth/register', { email, username, password, turnstileToken })
    localStorage.setItem('token', res.token)
    set({ user: res.user, token: res.token })
  },

  logout: () => {
    localStorage.removeItem('token')
    set({ user: null, token: null })
  },

  fetchMe: async () => {
    const token = localStorage.getItem('token')
    if (!token) return
    try {
      const res = await api.get<{ user: User }>('/auth/me')
      set({ user: res.user })
    } catch {
      localStorage.removeItem('token')
      set({ user: null, token: null })
    }
  },
}))
