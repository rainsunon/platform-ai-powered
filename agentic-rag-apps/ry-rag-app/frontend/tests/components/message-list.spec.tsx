import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { MessageList } from "@/components/chat/message-list"
import { useChatStore, type UiMessage } from "@/stores/chat-store"
import { SOURCE } from "../msw-server"

function seedMessages(messages: UiMessage[]) {
  useChatStore.setState({
    messages,
    sessionId: "session-1",
    streaming: false,
    runError: null,
    abort: null,
  })
}

describe("MessageList", () => {
  it("shows suggestions when the conversation is empty", () => {
    seedMessages([])
    render(<MessageList />)
    expect(screen.getByRole("heading", { name: /What can I help with/ })).toBeVisible()
    expect(screen.getByText(/error E1042/)).toBeVisible()
  })

  it("renders human and AI turns with the agent badge", () => {
    seedMessages([
      {
        id: "h1",
        role: "human",
        content: "How do I fix E1042?",
        agent: null,
        sources: [],
        streaming: false,
      },
      {
        id: "a1",
        role: "ai",
        content: "Restart the ingest worker.",
        agent: "rag",
        sources: [],
        streaming: false,
      },
    ])
    render(<MessageList />)
    expect(screen.getByTestId("message-human")).toHaveTextContent("How do I fix E1042?")
    expect(screen.getByTestId("message-ai")).toHaveTextContent("Restart the ingest worker.")
    expect(screen.getByText("rag")).toBeVisible()
    expect(screen.getByText("You")).toBeVisible()
  })

  it("shows a placeholder while the answer streams", () => {
    seedMessages([
      {
        id: "a1",
        role: "ai",
        content: "",
        agent: "deep",
        sources: [],
        streaming: true,
      },
    ])
    render(<MessageList />)
    expect(screen.getByText("Thinking…")).toBeVisible()
  })

  it("lists citations behind the answer", async () => {
    seedMessages([
      {
        id: "a1",
        role: "ai",
        content: "Restart the ingest worker. [1]",
        agent: "rag",
        sources: [SOURCE],
        streaming: false,
      },
    ])
    render(<MessageList />)
    expect(screen.getByText("1 citation")).toBeVisible()
    await userEvent.click(screen.getByText("1 citation"))
    expect(screen.getByText("runbook.md")).toBeVisible()
    expect(screen.getByText(/Restart the ingest worker after draining/)).toBeVisible()
  })

  it("clicking a suggestion sends it to the agent", async () => {
    seedMessages([])
    render(<MessageList />)
    const user = userEvent.setup()
    await user.click(screen.getByText(/Search the web/))
    await vi.waitFor(() => {
      expect(useChatStore.getState().messages.at(-1)?.content).toBe(
        "Restart the ingest worker. [1]",
      )
    })
    expect(useChatStore.getState().messages[0]?.role).toBe("human")
  })
})
