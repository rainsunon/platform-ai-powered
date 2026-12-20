import { create } from "zustand"

import { apiClient } from "@/lib/api"
import { importKnowledgeUrlStream, uploadKnowledgeStream, type KnowledgeUpload } from "@/lib/streams"
import { handleUnauthorized } from "@/stores/auth-store"
import { useTraceStore } from "@/stores/trace-store"
import type { DocumentSummary, KnowledgeUsage, UploadDocumentEvent } from "@/types/api"

/** Extensions sent as raw base64 bytes; everything else is uploaded as text. */
const BINARY_EXTENSIONS = new Set(["pdf", "docx"])

type KnowledgeState = {
  documents: DocumentSummary[]
  usage: KnowledgeUsage | null
  loading: boolean
  uploading: boolean
  error: string | null
  load: () => Promise<void>
  uploadFile: (file: File) => Promise<void>
  importUrl: (url: string) => Promise<void>
  remove: (documentId: string) => Promise<void>
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".")
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase()
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener("load", () => {
      const result = reader.result
      if (typeof result === "string" && result.startsWith("data:")) {
        resolve(result.slice(result.indexOf(",") + 1))
      } else {
        reject(new Error("Could not read the file"))
      }
    })
    reader.addEventListener("error", () => reject(new Error("Could not read the file")))
    reader.readAsDataURL(file)
  })
}

function toUploadBody(file: File, text: string): KnowledgeUpload {
  if (BINARY_EXTENSIONS.has(extensionOf(file.name))) {
    return { title: file.name, content_base64: text, content_type: file.type || undefined }
  }
  return { title: file.name, content: text, content_type: file.type || undefined }
}

export const useKnowledgeStore = create<KnowledgeState>((set) => ({
  documents: [],
  usage: null,
  loading: false,
  uploading: false,
  error: null,

  load: async () => {
    set({ loading: true, error: null })
    try {
      const listing = await apiClient.listKnowledge()
      set({ documents: listing.documents, usage: listing.usage, loading: false })
    } catch (error) {
      handleUnauthorized(error)
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load" })
    }
  },

  uploadFile: async (file) => {
    const state = useKnowledgeStore.getState()
    if (state.usage !== null) {
      if (file.size > state.usage.max_upload_bytes) {
        set({ error: "The file is larger than the upload limit" })
        return
      }
      if (state.usage.used_bytes + file.size > state.usage.max_bytes) {
        set({ error: "The file would exceed your storage quota" })
        return
      }
    }
    let body: KnowledgeUpload
    try {
      const raw = BINARY_EXTENSIONS.has(extensionOf(file.name))
        ? await readFileAsBase64(file)
        : await file.text()
      body = toUploadBody(file, raw)
    } catch {
      set({ error: "Could not read the file" })
      return
    }
    set({ uploading: true, error: null })
    useTraceStore.getState().startTrace(`Ingest · ${file.name}`)
    const applyListing = (document: DocumentSummary, nextUsage: KnowledgeUsage) => {
      set((state) => ({
        documents: [document, ...state.documents.filter((d) => d.id !== document.id)],
        usage: nextUsage,
      }))
    }
    const handleEvent = (event: UploadDocumentEvent) => {
      if (event.event === "trace") {
        useTraceStore.getState().push(event.data)
      } else if (event.event === "document") {
        applyListing(event.data.document, event.data.usage)
      } else if (event.event === "error") {
        set({ error: event.data.detail })
      }
    }
    try {
      await uploadKnowledgeStream(body, { onEvent: handleEvent })
    } catch (error) {
      handleUnauthorized(error)
      set({ error: error instanceof Error ? error.message : "The upload failed" })
    } finally {
      set({ uploading: false })
      useTraceStore.getState().endTrace()
    }
  },

  importUrl: async (url) => {
    set({ uploading: true, error: null })
    useTraceStore.getState().startTrace(`Import · ${url}`)
    const handleEvent = (event: UploadDocumentEvent) => {
      if (event.event === "trace") {
        useTraceStore.getState().push(event.data)
      } else if (event.event === "document") {
        set((state) => ({
          documents: [event.data.document, ...state.documents],
          usage: event.data.usage,
        }))
      } else if (event.event === "error") {
        set({ error: event.data.detail })
      }
    }
    try {
      await importKnowledgeUrlStream({ url }, { onEvent: handleEvent })
    } catch (error) {
      handleUnauthorized(error)
      set({ error: error instanceof Error ? error.message : "The import failed" })
    } finally {
      set({ uploading: false })
      useTraceStore.getState().endTrace()
    }
  },

  remove: async (documentId) => {
    try {
      await apiClient.deleteDocument(documentId)
      set((state) => ({
        documents: state.documents.filter((d) => d.id !== documentId),
      }))
      await useKnowledgeStore.getState().load()
    } catch (error) {
      handleUnauthorized(error)
      set({ error: error instanceof Error ? error.message : "Delete failed" })
    }
  },
}))
