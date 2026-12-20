import { create } from "zustand"

import type { TraceEvent } from "@/types/api"

type TraceState = {
  label: string | null
  events: TraceEvent[]
  startTrace: (label: string) => void
  push: (event: TraceEvent) => void
  endTrace: () => void
  clear: () => void
}

export const useTraceStore = create<TraceState>((set) => ({
  label: null,
  events: [],

  startTrace: (label) => set({ label, events: [] }),

  push: (event) =>
    set((state) => (state.label === null ? state : { events: [...state.events, event] })),

  endTrace: () => set({ label: null }),

  clear: () => set({ label: null, events: [] }),
}))
