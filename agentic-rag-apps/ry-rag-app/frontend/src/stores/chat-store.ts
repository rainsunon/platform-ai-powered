import { create } from "zustand"

import { readStorage, writeStorage } from "@/lib/storage"
import { streamChat } from "@/lib/streams"
import { handleUnauthorized } from "@/stores/auth-store"
import { useSessionsStore } from "@/stores/sessions-store"
import { useTraceStore } from "@/stores/trace-store"
import type { AgentName, ChatMessage, ChatStreamEvent, Source } from "@/types/api"

export type UiMessage = {
  id: string
  role: "human" | "ai"
  content: string
  agent: AgentName | null
  sources: Source[]
  streaming: boolean
}

type AgentPreference = { version: 1; agent: AgentName }

const AGENT_KEY = "agent"

function defaultAgent(): AgentName {
  const preference = readStorage<AgentPreference | null>(AGENT_KEY, null)
  return preference !== null && (preference.agent === "deep" || preference.agent === "rag")
    ? preference.agent
    : "deep"
}

let nextMessageId = 0
function messageId(): string {
  nextMessageId += 1
  return `m${nextMessageId}`
}

function toUiMessage(message: ChatMessage): UiMessage {
  const agent: AgentName | null =
    message.agent === "deep" || message.agent === "rag" ? message.agent : null
  return {
    id: messageId(),
    role: message.role === "ai" ? "ai" : "human",
    content: message.content,
    agent: message.role === "ai" ? agent : null,
    sources: message.role === "ai" ? message.sources : [],
    streaming: false,
  }
}

type ChatState = {
  sessionId: string | null
  messages: UiMessage[]
  agent: AgentName
  streaming: boolean
  runError: string | null
  abort: (() => void) | null
  setAgent: (agent: AgentName) => void
  reset: () => void
  loadTranscript: (sessionId: string, messages: ChatMessage[]) => void
  send: (text: string) => Promise<void>
  stop: () => void
}

export const useChatStore = create<ChatState>((set, get) => ({
  sessionId: null,
  messages: [],
  agent: defaultAgent(),
  streaming: false,
  runError: null,
  abort: null,

  setAgent: (agent) => {
    writeStorage(AGENT_KEY, { version: 1, agent } satisfies AgentPreference)
    set({ agent })
  },

  reset: () => {
    get().abort?.()
    set({ sessionId: null, messages: [], streaming: false, runError: null, abort: null })
    useTraceStore.getState().clear()
  },

  loadTranscript: (sessionId, messages) => {
    get().abort?.()
    set({
      sessionId,
      messages: messages.filter((m) => m.role === "human" || m.role === "ai").map(toUiMessage),
      streaming: false,
      runError: null,
      abort: null,
    })
    useTraceStore.getState().clear()
  },

  send: async (text) => {
    if (get().streaming || text.trim() === "") {
      return
    }
    const agent = get().agent
    const controller = new AbortController()
    const humanId = messageId()
    const answerId = messageId()
    set((state) => ({
      messages: [
        ...state.messages,
        { id: humanId, role: "human", content: text, agent: null, sources: [], streaming: false },
        { id: answerId, role: "ai", content: "", agent, sources: [], streaming: true },
      ],
      streaming: true,
      runError: null,
      abort: () => controller.abort(),
    }))
    useTraceStore.getState().startTrace(`Chat · ${agent} agent`)

    const applyToAnswer = (patch: Partial<UiMessage>) =>
      set((state) => ({
        messages: state.messages.map((m) => (m.id === answerId ? { ...m, ...patch } : m)),
      }))

    const handleEvent = (event: ChatStreamEvent) => {
      if (event.event === "session") {
        set({ sessionId: event.data.id })
        // The sidebar picks up the title after the run via refreshTitles().
        useSessionsStore.setState({ selectedId: event.data.id })
      } else if (event.event === "trace") {
        useTraceStore.getState().push(event.data)
      } else if (event.event === "chunk") {
        set((state) => ({
          messages: state.messages.map((m) =>
            m.id === answerId ? { ...m, content: m.content + event.data.text } : m,
          ),
        }))
      } else if (event.event === "answer") {
        applyToAnswer({
          content: event.data.content,
          sources: event.data.sources,
          agent: event.data.agent,
          streaming: false,
        })
      } else if (event.event === "error") {
        set({ runError: event.data.message })
        applyToAnswer({ streaming: false })
      }
    }

    try {
      await streamChat(text, {
        sessionId: get().sessionId ?? undefined,
        agent,
        signal: controller.signal,
        onEvent: handleEvent,
      })
      await useSessionsStore.getState().refreshTitles()
    } catch (error) {
      if (controller.signal.aborted) {
        // The backend drops an interrupted run: nothing is stored.
        set((state) => ({ messages: state.messages.filter((m) => m.id !== answerId) }))
      } else {
        handleUnauthorized(error)
        set({ runError: error instanceof Error ? error.message : "The run failed" })
        applyToAnswer({ streaming: false })
      }
    } finally {
      set((state) => ({
        streaming: false,
        messages: state.messages.map((m) => ({ ...m, streaming: false })),
        abort: null,
      }))
      useTraceStore.getState().endTrace()
    }
  },

  stop: () => {
    get().abort?.()
  },
}))
