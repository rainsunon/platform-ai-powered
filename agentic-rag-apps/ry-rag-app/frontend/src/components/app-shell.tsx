import { useEffect, useState } from "react"
import { LogOutIcon, RadioTowerIcon } from "lucide-react"

import { SessionList } from "@/components/sidebar/session-list"
import { DocumentList } from "@/components/sidebar/document-list"
import { MessageList } from "@/components/chat/message-list"
import { Composer } from "@/components/chat/composer"
import { TracePanel } from "@/components/trace/trace-panel"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { useAuthStore } from "@/stores/auth-store"
import { useChatStore } from "@/stores/chat-store"
import { useKnowledgeStore } from "@/stores/knowledge-store"
import { useSessionsStore } from "@/stores/sessions-store"

export function AppShell() {
  const identity = useAuthStore((state) => state.identity)
  const logout = useAuthStore((state) => state.logout)
  const streaming = useChatStore((state) => state.streaming)
  const loadSessions = useSessionsStore((state) => state.load)
  const loadKnowledge = useKnowledgeStore((state) => state.load)
  const [traceOpen, setTraceOpen] = useState(true)

  useEffect(() => {
    void loadSessions()
    void loadKnowledge()
  }, [loadSessions, loadKnowledge])

  return (
    <div className="flex h-full">
      <aside className="bg-sidebar flex w-72 shrink-0 flex-col border-r">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="font-semibold tracking-tight">RY-RAG</span>
          {identity !== null && (
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{identity.role}</Badge>
              <Button
                variant="ghost"
                size="icon"
                title="Sign out"
                aria-label="Sign out"
                onClick={() => void logout()}
              >
                <LogOutIcon />
              </Button>
            </div>
          )}
        </div>
        <Separator />
        <SessionList />
        <Separator />
        <DocumentList />
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 items-center justify-end gap-2 border-b px-4">
          <Button
            variant={traceOpen ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setTraceOpen((open) => !open)}
          >
            <RadioTowerIcon data-testid={streaming ? "trace-live" : undefined} />
            Trace
          </Button>
        </header>
        <MessageList />
        <Composer />
      </main>

      {traceOpen && <TracePanel />}
    </div>
  )
}
