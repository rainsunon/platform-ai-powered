import { useState, type KeyboardEvent } from "react"
import { ArrowUpIcon, SquareIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { useChatStore } from "@/stores/chat-store"
import type { AgentName } from "@/types/api"

const AGENT_OPTIONS: { value: AgentName; label: string; hint: string }[] = [
  { value: "deep", label: "Deep", hint: "Plans and runs multi-step work in sandboxes" },
  { value: "rag", label: "RAG", hint: "Answers from your documents with citations" },
]

export function Composer() {
  const agent = useChatStore((state) => state.agent)
  const setAgent = useChatStore((state) => state.setAgent)
  const streaming = useChatStore((state) => state.streaming)
  const send = useChatStore((state) => state.send)
  const stop = useChatStore((state) => state.stop)
  const [text, setText] = useState("")

  const submit = () => {
    if (streaming || text.trim() === "") {
      return
    }
    const message = text
    setText("")
    void send(message)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      submit()
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-6 pb-4">
      <div className="mb-2 flex items-center gap-2" role="radiogroup" aria-label="Agent">
        {AGENT_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={agent === option.value}
            title={option.hint}
            onClick={() => setAgent(option.value)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              agent === option.value
                ? "bg-primary text-primary-foreground border-primary"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="border-input flex items-end gap-2 rounded-xl border bg-background p-2 shadow-xs">
        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Ask anything. Enter to send, Shift+Enter for a new line."
          aria-label="Message"
          rows={1}
          className="max-h-48 min-h-9 resize-none border-0 shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        {streaming ? (
          <Button
            size="icon"
            variant="destructive"
            aria-label="Stop the run"
            title="Stop the run"
            onClick={stop}
          >
            <SquareIcon />
          </Button>
        ) : (
          <Button
            size="icon"
            aria-label="Send the message"
            title="Send the message"
            disabled={text.trim() === ""}
            onClick={submit}
          >
            <ArrowUpIcon />
          </Button>
        )}
      </div>
    </div>
  )
}
