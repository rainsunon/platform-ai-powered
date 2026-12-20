import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { server } from "../msw-server"
import { CHAT_FRAMES, SESSION, SESSION_DETAIL, chatStreamResponse } from "../msw-server"
import { useChatStore } from "@/stores/chat-store"
import { useSessionsStore } from "@/stores/sessions-store"
import { useTraceStore } from "@/stores/trace-store"

beforeEach(() => {
  useSessionsStore.setState({
    sessions: [],
    selectedId: null,
    loading: false,
    error: null,
  })
  useChatStore.setState({
    sessionId: null,
    messages: [],
    agent: "deep",
    streaming: false,
    runError: null,
    abort: null,
  })
  useTraceStore.setState({ label: null, events: [] })
})

describe("sessions store", () => {
  it("loads the conversation list", async () => {
    await useSessionsStore.getState().load()
    expect(useSessionsStore.getState().sessions).toEqual([SESSION])
  })

  it("opening a conversation loads its transcript into the chat store", async () => {
    await useSessionsStore.getState().select(SESSION.id)
    const chat = useChatStore.getState()
    expect(useSessionsStore.getState().selectedId).toBe(SESSION.id)
    expect(chat.sessionId).toBe(SESSION.id)
    expect(chat.messages).toHaveLength(2)
    expect(chat.messages[0]?.content).toBe("How do I fix E1042?")
    expect(chat.messages[1]?.agent).toBe("rag")
    expect(chat.messages[1]?.sources[0]?.title).toBe("runbook.md")
  })

  it("opening a missing conversation sets the error", async () => {
    await useSessionsStore.getState().select("missing")
    expect(useSessionsStore.getState().error).toBe("No such conversation.")
  })

  it("new chat resets the transcript", async () => {
    await useSessionsStore.getState().select(SESSION.id)
    await useSessionsStore.getState().select(null)
    expect(useChatStore.getState().messages).toEqual([])
    expect(useChatStore.getState().sessionId).toBeNull()
    expect(useSessionsStore.getState().selectedId).toBeNull()
  })

  it("renames a conversation in the list", async () => {
    useSessionsStore.setState({ sessions: [SESSION] })
    await useSessionsStore.getState().rename(SESSION.id, "Renamed")
    expect(useSessionsStore.getState().sessions[0]?.title).toBe("Renamed")
  })

  it("deletes a conversation and deselects it when selected", async () => {
    useSessionsStore.setState({ sessions: [SESSION], selectedId: SESSION.id })
    useChatStore.setState({ sessionId: SESSION.id })
    await useSessionsStore.getState().remove(SESSION.id)
    expect(useSessionsStore.getState().sessions).toEqual([])
    expect(useSessionsStore.getState().selectedId).toBeNull()
    expect(useChatStore.getState().sessionId).toBeNull()
  })
})

describe("chat store", () => {
  it("streams a run end to end", async () => {
    await useChatStore.getState().send("How do I fix E1042?")
    const state = useChatStore.getState()
    expect(state.streaming).toBe(false)
    expect(state.sessionId).toBe(SESSION.id)
    expect(state.messages).toHaveLength(2)
    expect(state.messages[0]?.role).toBe("human")
    expect(state.messages[0]?.content).toBe("How do I fix E1042?")
    const answer = state.messages[1]
    expect(answer?.role).toBe("ai")
    expect(answer?.content).toBe("Restart the ingest worker. [1]")
    expect(answer?.sources[0]?.title).toBe("runbook.md")
    expect(answer?.streaming).toBe(false)
    expect(answer?.agent).toBe("rag")
  })

  it("records the session and refreshes the sidebar titles after a run", async () => {
    await useChatStore.getState().send("How do I fix E1042?")
    expect(useSessionsStore.getState().selectedId).toBe(SESSION.id)
    expect(useSessionsStore.getState().sessions).toEqual([SESSION])
  })

  it("pushes trace events into the trace store during a run", async () => {
    await useChatStore.getState().send("How do I fix E1042?")
    expect(useTraceStore.getState().events).toEqual([CHAT_FRAMES[1]?.data])
  })

  it("keeps the run error and closes the answer on an error frame", async () => {
    server.use(
      http.get("/api/chat/stream", () =>
        chatStreamResponse([{ event: "error", data: { message: "ValueError: boom" } }]),
      ),
    )
    await useChatStore.getState().send("break")
    const state = useChatStore.getState()
    expect(state.runError).toBe("ValueError: boom")
    expect(state.messages[1]?.streaming).toBe(false)
  })

  it("stop drops the in-flight answer and nothing is kept", async () => {
    server.use(
      http.get("/api/chat/stream", () => {
        const stream = new ReadableStream<Uint8Array>({
          start() {
            // Never produces a frame: like a run still thinking.
          },
        })
        return new HttpResponse(stream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        })
      }),
    )
    const sendPromise = useChatStore.getState().send("slow question")
    await vi.waitFor(() => {
      expect(useChatStore.getState().streaming).toBe(true)
    })
    useChatStore.getState().stop()
    await sendPromise
    const state = useChatStore.getState()
    expect(state.streaming).toBe(false)
    // The backend drops an interrupted run: only the human turn remains.
    expect(state.messages.map((m) => m.role)).toEqual(["human"])
  })

  it("persists the agent choice in localStorage", () => {
    useChatStore.getState().setAgent("rag")
    expect(useChatStore.getState().agent).toBe("rag")
    expect(localStorage.getItem("ry-rag.frontend.agent")).toBe('{"version":1,"agent":"rag"}')
  })

  it("loads a stored transcript verbatim", () => {
    useChatStore.getState().loadTranscript(SESSION.id, SESSION_DETAIL.messages)
    expect(useChatStore.getState().messages).toHaveLength(2)
  })
})
