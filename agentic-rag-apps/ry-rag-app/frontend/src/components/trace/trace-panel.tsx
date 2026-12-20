import { useEffect, useRef } from "react"
import { ActivityIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { useTraceStore } from "@/stores/trace-store"

export function TracePanel() {
  const label = useTraceStore((state) => state.label)
  const events = useTraceStore((state) => state.events)
  const viewport = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = viewport.current
    if (element !== null) {
      element.scrollTop = element.scrollHeight
    }
  }, [events.length])

  return (
    <aside className="bg-muted/30 flex w-80 shrink-0 flex-col border-l" aria-label="Trace">
      <div className="flex h-12 items-center gap-2 border-b px-4">
        <ActivityIcon className="size-4" />
        <span className="text-sm font-medium">Trace</span>
        {label !== null && <Badge variant="secondary">{label}</Badge>}
        <span className="text-muted-foreground ml-auto text-xs">
          {events.length} {events.length === 1 ? "event" : "events"}
        </span>
      </div>
      <ScrollArea className="min-h-0 flex-1" viewportRef={viewport}>
        <ol className="flex flex-col gap-1 p-2">
          {events.length === 0 ? (
            <li className="text-muted-foreground p-4 text-sm">
              Events from the next run appear here: model calls, tool calls, sandbox commands,
              security checks.
            </li>
          ) : (
            events.map((event, index) => (
              <li
                key={`${event.span_id}-${index}`}
                className="rounded-md border bg-background px-2 py-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{event.label}</span>
                  <span
                    className={cn(
                      "text-muted-foreground shrink-0 font-mono text-[10px]",
                      event.type === "run_failed" && "text-destructive",
                      event.type === "security_flagged" && "text-destructive",
                    )}
                  >
                    {event.type}
                  </span>
                </div>
                {event.duration_ms !== null && (
                  <span className="text-muted-foreground font-mono text-[10px]">
                    {Math.round(event.duration_ms)} ms
                  </span>
                )}
              </li>
            ))
          )}
        </ol>
      </ScrollArea>
    </aside>
  )
}
