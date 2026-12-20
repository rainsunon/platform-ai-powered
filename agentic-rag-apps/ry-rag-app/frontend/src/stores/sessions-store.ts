import { create } from "zustand"

import { apiClient } from "@/lib/api"
import { handleUnauthorized } from "@/stores/auth-store"
import { useChatStore } from "@/stores/chat-store"
import type { SessionDetail, SessionSummary } from "@/types/api"

type SessionsState = {
  sessions: SessionSummary[]
  selectedId: string | null
  loading: boolean
  error: string | null
  load: () => Promise<void>
  select: (sessionId: string | null) => Promise<void>
  rename: (sessionId: string, title: string) => Promise<void>
  remove: (sessionId: string) => Promise<void>
  refreshTitles: () => Promise<void>
}

export const useSessionsStore = create<SessionsState>((set, get) => ({
  sessions: [],
  selectedId: null,
  loading: false,
  error: null,

  load: async () => {
    set({ loading: true, error: null })
    try {
      const sessions = await apiClient.listSessions()
      set({ sessions, loading: false })
    } catch (error) {
      handleUnauthorized(error)
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load" })
    }
  },

  select: async (sessionId) => {
    set({ selectedId: sessionId })
    if (sessionId === null) {
      useChatStore.getState().reset()
      return
    }
    set({ loading: true, error: null })
    try {
      const detail: SessionDetail = await apiClient.getSession(sessionId)
      if (get().selectedId !== sessionId) {
        return // selection moved on while loading
      }
      useChatStore.getState().loadTranscript(sessionId, detail.messages)
      set({ loading: false })
    } catch (error) {
      handleUnauthorized(error)
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load" })
    }
  },

  rename: async (sessionId, title) => {
    try {
      const summary = await apiClient.renameSession(sessionId, title)
      set((state) => ({
        sessions: state.sessions.map((session) =>
          session.id === sessionId ? summary : session,
        ),
      }))
    } catch (error) {
      handleUnauthorized(error)
      set({ error: error instanceof Error ? error.message : "Rename failed" })
    }
  },

  remove: async (sessionId) => {
    try {
      await apiClient.deleteSession(sessionId)
      const wasSelected = get().selectedId === sessionId
      set((state) => ({ sessions: state.sessions.filter((s) => s.id !== sessionId) }))
      if (wasSelected) {
        await get().select(null)
      }
    } catch (error) {
      handleUnauthorized(error)
      set({ error: error instanceof Error ? error.message : "Delete failed" })
    }
  },

  refreshTitles: async () => {
    try {
      const sessions = await apiClient.listSessions()
      set({ sessions })
    } catch (error) {
      handleUnauthorized(error)
    }
  },
}))
