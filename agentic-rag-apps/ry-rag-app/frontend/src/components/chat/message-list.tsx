import { useEffect, useRef } from "react"
import { Loader2Icon, QuoteIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { useChatStore, type UiMessage } from "@/stores/chat-store"

function Sources({ sources }: { sources: UiMessage["sources"] }) {
  if (sources.length === 0) {
    return null
  }
  return (
    <details className="mt-2">
      <summary className="text-muted-foreground flex cursor-pointer items-center gap-1 text-xs select-none">
        <QuoteIcon className="size-3" />
        {sources.length} citation{sources.length > 1 ? "s" : ""}
      </summary>
      <ol className="mt-2 flex list-decimal flex-col gap-2 pl-4 text-xs">
        {sources.map((source) => (
          <li key={`${source.document_id}-${source.index}`} className="space-y-1">
            <p className="font-medium">
              {source.title}
              {source.section !== null && (
                <span className="text-muted-foreground"> · {source.section}</span>
              )}
            </p>
            <p className="text-muted-foreground line-clamp-3">{source.excerpt}</p>
          </li>
        ))}
      </ol>
    </details>
  )
}

function MessageItem({ message }: { message: UiMessage }) {
  const isHuman = message.role === "human"
  return (
    <div
      className={cn("flex w-full flex-col gap-1", isHuman ? "items-end" : "items-start")}
      data-testid={`message-${message.role}`}
    >
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="font-medium uppercase">{isHuman ? "You" : "RY-RAG"}</span>
        {message.agent !== null && <Badge variant="outline">{message.agent}</Badge>}
      </div>
      <div
        className={cn(
          "max-w-[85%] rounded-lg px-4 py-2.5 text-sm whitespace-pre-wrap",
          isHuman ? "bg-primary text-primary-foreground" : "bg-muted",
          message.streaming && "after:ml-0.5 after:content-['▍']",
        )}
      >
        {message.content === "" && message.streaming ? "Thinking…" : message.content}
        {message.streaming && <Loader2Icon className="ml-1 inline size-3 animate-spin" />}
      </div>
      <Sources sources={message.sources} />
    </div>
  )
}

const SUGGESTIONS = [
  "What do my documents say about fixing error E1042?",
  "Search the web for the vendor's runbook and summarize it.",
  "Write a script that checks the database and test it.",
]

export function MessageList() {
  const messages = useChatStore((state) => state.messages)
  const send = useChatStore((state) => state.send)
  const streaming = useChatStore((state) => state.streaming)
  const runError = useChatStore((state) => state.runError)
  const viewport = useRef<HTMLDivElement>(null)

  const lastContent = messages.at(-1)?.content ?? ""
  useEffect(() => {
    const element = viewport.current
    if (element !== null) {
      element.scrollTop = element.scrollHeight
    }
  }, [messages.length, lastContent])

  return (
    <ScrollArea className="min-h-0 flex-1" viewportRef={viewport} viewportClassName="px-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 py-6">
        {runError !== null && (
          <p role="alert" className="text-destructive mx-auto text-sm">
            The run failed: {runError}
          </p>
        )}
        {messages.length === 0 ? (
          <div className="flex flex-col gap-4 py-16 text-center">
            <h2 className="text-lg font-semibold">What can I help with?</h2>
            <div className="mx-auto flex max-w-md flex-col gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={streaming}
                  className="border-input rounded-lg border bg-background px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent"
                  onClick={() => void send(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) => <MessageItem key={message.id} message={message} />)
        )}
      </div>
    </ScrollArea>
  )
}
