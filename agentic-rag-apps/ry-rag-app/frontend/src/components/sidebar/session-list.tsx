import { useState } from "react"
import { MessageSquareIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { formatRelativeTime } from "@/lib/format"
import { useChatStore } from "@/stores/chat-store"
import { useSessionsStore } from "@/stores/sessions-store"

function RenameDialog({
  sessionId,
  title,
  open,
  onOpenChange,
}: {
  sessionId: string
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const rename = useSessionsStore((state) => state.rename)
  const [value, setValue] = useState(title)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Rename conversation</DialogTitle>
          <DialogDescription>Choose a new title for the conversation.</DialogDescription>
        </DialogHeader>
        <Input
          value={value}
          maxLength={200}
          onChange={(event) => setValue(event.target.value)}
          aria-label="Conversation title"
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button
              disabled={value.trim() === ""}
              onClick={() => void rename(sessionId, value)}
            >
              Save
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeleteDialog({
  sessionId,
  open,
  onOpenChange,
}: {
  sessionId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const remove = useSessionsStore((state) => state.remove)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete conversation</DialogTitle>
          <DialogDescription>
            The conversation and its messages are removed permanently.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button variant="destructive" onClick={() => void remove(sessionId)}>
              Delete
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SessionRow({ id, title, updated_at }: { id: string; title: string; updated_at: string }) {
  const selected = useSessionsStore((state) => state.selectedId)
  const select = useSessionsStore((state) => state.select)
  const isSelected = selected === id
  const [renaming, setRenaming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  return (
    <div
      className={`group flex items-center gap-1 rounded-md px-2 py-1.5 text-sm ${
        isSelected ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60"
      }`}
    >
      <button
        type="button"
        className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left"
        onClick={() => void select(id)}
      >
        <span className="w-full truncate font-medium">{title}</span>
        <span className="text-muted-foreground text-xs">{formatRelativeTime(updated_at)}</span>
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="size-7 opacity-0 group-hover:opacity-100"
        aria-label={`Rename ${title}`}
        onClick={() => setRenaming(true)}
      >
        <PencilIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-7 opacity-0 group-hover:opacity-100"
        aria-label={`Delete ${title}`}
        onClick={() => setDeleting(true)}
      >
        <Trash2Icon />
      </Button>
      <RenameDialog sessionId={id} title={title} open={renaming} onOpenChange={setRenaming} />
      <DeleteDialog sessionId={id} open={deleting} onOpenChange={setDeleting} />
    </div>
  )
}

export function SessionList() {
  const sessions = useSessionsStore((state) => state.sessions)
  const select = useSessionsStore((state) => state.select)
  const reset = useChatStore((state) => state.reset)

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label="Conversations">
      <div className="flex items-center justify-between px-4 py-2">
        <span className="text-muted-foreground text-xs font-medium uppercase">Chats</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            reset()
            void select(null)
          }}
        >
          <PlusIcon />
          New
        </Button>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-0.5 px-2">
          {sessions.length === 0 ? (
            <p className="text-muted-foreground px-2 py-4 text-sm">No conversations yet.</p>
          ) : (
            sessions.map((session) => (
              <SessionRow
                key={session.id}
                id={session.id}
                title={session.title}
                updated_at={session.updated_at}
              />
            ))
          )}
        </div>
      </ScrollArea>
      <div className="text-muted-foreground flex items-center gap-2 px-4 py-2 text-xs">
        <MessageSquareIcon className="size-3.5" />
        {sessions.reduce((total, session) => total + session.message_count, 0)} messages
      </div>
    </section>
  )
}
