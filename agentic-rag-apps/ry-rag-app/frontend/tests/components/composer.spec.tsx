import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { Composer } from "@/components/chat/composer"
import { useChatStore } from "@/stores/chat-store"

describe("Composer", () => {
  it("switches agents and persists the choice", async () => {
    useChatStore.setState({ agent: "deep", streaming: false, messages: [], sessionId: null, runError: null, abort: null })
    render(<Composer />)
    await userEvent.click(screen.getByRole("radio", { name: "RAG" }))
    expect(useChatStore.getState().agent).toBe("rag")
    expect(localStorage.getItem("ry-rag.frontend.agent")).toContain('"agent":"rag"')
    expect(screen.getByRole("radio", { name: "RAG" })).toBeChecked()
  })

  it("sends on Enter and clears the box", async () => {
    useChatStore.setState({ agent: "deep", streaming: false, messages: [], sessionId: null, runError: null, abort: null })
    render(<Composer />)
    const user = userEvent.setup()
    const textarea = screen.getByLabelText("Message")
    await user.type(textarea, "What does the runbook say?")
    await user.keyboard("{Enter}")
    await vi.waitFor(() => {
      expect(useChatStore.getState().messages[0]?.content).toBe("What does the runbook say?")
    })
    expect(textarea).toHaveValue("")
  })

  it("keeps a newline on Shift+Enter and disables send while empty", async () => {
    useChatStore.setState({ agent: "deep", streaming: false, messages: [], sessionId: null, runError: null, abort: null })
    render(<Composer />)
    const user = userEvent.setup()
    const textarea = screen.getByLabelText("Message")
    expect(screen.getByRole("button", { name: "Send the message" })).toBeDisabled()
    await user.type(textarea, "line one")
    await user.keyboard("{Shift>}{Enter}{/Shift}")
    expect(textarea).toHaveValue("line one\n")
    expect(useChatStore.getState().messages).toEqual([])
  })

  it("shows stop instead of send while streaming", () => {
    useChatStore.setState({
      agent: "deep",
      streaming: true,
      messages: [],
      sessionId: null,
      runError: null,
      abort: () => {},
    })
    render(<Composer />)
    expect(screen.getByRole("button", { name: "Stop the run" })).toBeVisible()
    expect(screen.queryByRole("button", { name: "Send the message" })).toBeNull()
  })
})
