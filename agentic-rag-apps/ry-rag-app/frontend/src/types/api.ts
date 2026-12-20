/** DTOs matching the FastAPI backend under /api. */

export type Role = "admin" | "user" | "guest"

export type Identity = {
  entity_id: string
  entity_type: Role
  name: string | null
  role: Role
  expires_at: string
}

export type SessionSummary = {
  id: string
  title: string
  created_at: string
  updated_at: string
  message_count: number
}

export type Source = {
  index: number
  document_id: string
  title: string
  chunk_index: number
  section: string | null
  score: number | null
  excerpt: string
}

export type TraceEvent = {
  type: string
  label: string
  timestamp: string
  payload: Record<string, unknown>
  span_id: string
  parent_id: string | null
  duration_ms: number | null
}

export type ChatMessage = {
  role: "human" | "ai" | "system" | "tool"
  agent: string | null
  sources: Source[]
  trace: TraceEvent[]
  content: string
}

export type SessionDetail = SessionSummary & {
  messages: ChatMessage[]
}

export type DocumentSummary = {
  id: string
  title: string
  size_bytes: number
  chunk_count: number
  created_at: string
}

export type KnowledgeUsage = {
  used_bytes: number
  max_bytes: number
  max_file_bytes: number
  max_upload_bytes: number
}

export type KnowledgeListing = {
  documents: DocumentSummary[]
  usage: KnowledgeUsage
}

export type AgentName = "deep" | "rag"

export type ChatStreamEvent =
  | { event: "session"; data: { id: string; title: string; new: boolean } }
  | { event: "trace"; data: TraceEvent }
  | { event: "chunk"; data: { text: string } }
  | {
      event: "answer"
      data: { content: string; agent: AgentName; sources: Source[] }
    }
  | { event: "error"; data: { message: string } }

export type UploadDocumentEvent =
  | { event: "trace"; data: TraceEvent }
  | { event: "document"; data: { document: DocumentSummary; usage: KnowledgeUsage } }
  | { event: "error"; data: { status: number; detail: string } }

export type Health = {
  status: string
  environment: string
  version: string | null
}
