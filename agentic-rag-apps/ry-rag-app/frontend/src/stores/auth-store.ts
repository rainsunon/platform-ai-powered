import { create } from "zustand"

import { apiClient, UnauthorizedError } from "@/lib/api"
import type { Identity, Role } from "@/types/api"

type AuthState = {
  identity: Identity | null
  booting: boolean
  signingIn: boolean
  error: string | null
  boot: () => Promise<void>
  login: (name: string, password: string, role?: Role) => Promise<void>
  guest: () => Promise<void>
  logout: () => Promise<void>
  expire: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  identity: null,
  booting: true,
  signingIn: false,
  error: null,

  boot: async () => {
    set({ booting: true })
    try {
      const identity = await apiClient.me()
      set({ identity, booting: false, error: null })
    } catch {
      set({ identity: null, booting: false })
    }
  },

  login: async (name, password, role) => {
    set({ signingIn: true, error: null })
    try {
      const identity = await apiClient.login(name, password, role)
      set({ identity, signingIn: false, error: null })
    } catch (error) {
      set({ signingIn: false, error: error instanceof Error ? error.message : "Sign-in failed" })
      throw error
    }
  },

  guest: async () => {
    set({ signingIn: true, error: null })
    try {
      const identity = await apiClient.guest()
      set({ identity, signingIn: false, error: null })
    } catch (error) {
      set({ signingIn: false, error: error instanceof Error ? error.message : "Sign-in failed" })
      throw error
    }
  },

  logout: async () => {
    try {
      await apiClient.logout()
    } catch {
      // Even if the server call fails, the local session ends here.
    } finally {
      set({ identity: null, error: null })
    }
  },

  expire: () => {
    set({ identity: null })
  },
}))

/** Shared 401 handling: any store drops the session and rethrows. */
export function handleUnauthorized(error: unknown): void {
  if (error instanceof UnauthorizedError) {
    useAuthStore.getState().expire()
  }
}
