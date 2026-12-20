import { useRef, useState } from "react"
import { FileTextIcon, LinkIcon, Loader2Icon, Trash2Icon, UploadIcon } from "lucide-react"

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
import { formatBytes, formatRelativeTime } from "@/lib/format"
import { useKnowledgeStore } from "@/stores/knowledge-store"

function ImportUrlDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const importUrl = useKnowledgeStore((state) => state.importUrl)
  const uploading = useKnowledgeStore((state) => state.uploading)
  const [url, setUrl] = useState("")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Import a web page</DialogTitle>
          <DialogDescription>
            The page is fetched on the server and indexed like an uploaded document.
          </DialogDescription>
        </DialogHeader>
        <Input
          type="url"
          placeholder="https://example.com/docs"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          aria-label="Page URL"
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button disabled={url.trim() === "" || uploading} onClick={() => void importUrl(url)}>
            Import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function DocumentList() {
  const documents = useKnowledgeStore((state) => state.documents)
  const usage = useKnowledgeStore((state) => state.usage)
  const uploading = useKnowledgeStore((state) => state.uploading)
  const error = useKnowledgeStore((state) => state.error)
  const uploadFile = useKnowledgeStore((state) => state.uploadFile)
  const remove = useKnowledgeStore((state) => state.remove)
  const fileInput = useRef<HTMLInputElement>(null)
  const [importOpen, setImportOpen] = useState(false)

  const usedRatio = usage !== null ? Math.min(1, usage.used_bytes / usage.max_bytes) : 0

  return (
    <section className="flex min-h-0 flex-[1.2] flex-col" aria-label="Documents">
      <div className="flex items-center justify-between px-4 py-2">
        <span className="text-muted-foreground text-xs font-medium uppercase">Documents</span>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => setImportOpen(true)}>
            <LinkIcon />
            Link
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
          >
            {uploading ? <Loader2Icon className="animate-spin" /> : <UploadIcon />}
            Upload
          </Button>
          <input
            ref={fileInput}
            type="file"
            className="hidden"
            accept=".txt,.md,.csv,.json,.html,.pdf,.docx"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (file !== undefined) {
                void uploadFile(file)
              }
            }}
          />
        </div>
      </div>
      {error !== null && (
        <p role="alert" className="text-destructive px-4 pb-2 text-xs">
          {error}
        </p>
      )}
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-0.5 px-2">
          {documents.length === 0 ? (
            <p className="text-muted-foreground px-2 py-4 text-sm">
              No documents yet. Upload a file or import a page.
            </p>
          ) : (
            documents.map((document) => (
              <div
                key={document.id}
                className="group flex items-center gap-1 rounded-md px-2 py-1.5 text-sm hover:bg-sidebar-accent/60"
              >
                <FileTextIcon className="text-muted-foreground size-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium" title={document.title}>
                    {document.title}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {formatBytes(document.size_bytes)} · {document.chunk_count} chunks ·{" "}
                    {formatRelativeTime(document.created_at)}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 opacity-0 group-hover:opacity-100"
                  aria-label={`Delete ${document.title}`}
                  onClick={() => void remove(document.id)}
                >
                  <Trash2Icon />
                </Button>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
      {usage !== null && (
        <div className="border-t px-4 py-2">
          <div className="mb-1 flex justify-between text-xs text-muted-foreground">
            <span>Storage</span>
            <span>
              {formatBytes(usage.used_bytes)} of {formatBytes(usage.max_bytes)}
            </span>
          </div>
          <div
            className="bg-muted h-1.5 overflow-hidden rounded-full"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={usage.max_bytes}
            aria-valuenow={usage.used_bytes}
          >
            <div
              className="bg-primary h-full rounded-full transition-all"
              style={{ width: `${usedRatio * 100}%` }}
            />
          </div>
        </div>
      )}
      <ImportUrlDialog open={importOpen} onOpenChange={setImportOpen} />
    </section>
  )
}
