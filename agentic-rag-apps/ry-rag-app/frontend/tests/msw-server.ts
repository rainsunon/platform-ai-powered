import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"

import type {
  DocumentSummary,
  Identity,
  KnowledgeListing,
  SessionDetail,
  SessionSummary,
  Source,
  TraceEvent,
} from "@/types/api"

export const ADMIN: Identity = {
  entity_id: "e-admin",
  entity_type: "admin",
  name: "admin",
  role: "admin",
  expires_at: "2026-12-01T00:00:00Z",
}

export const GUEST: Identity = {
  entity_id: "e-guest",
  entity_type: "guest",
  name: "guest",
  role: "guest",
  expires_at: "2026-12-01T00:00:00Z",
}

export const TRACE_EVENT: TraceEvent = {
  type: "model_invoked",
  label: "qwen3.5:9b",
  timestamp: "2026-11-29T07:00:00Z",
  payload: { tokens: 12 },
  span_id: "span-1",
  parent_id: null,
  duration_ms: 320.5,
}

export const SOURCE: Source = {
  index: 1,
  document_id: "d1",
  title: "runbook.md",
  chunk_index: 0,
  section: "Recovery",
  score: 7.5,
  excerpt: "Restart the ingest worker after draining the queue.",
}

export const SESSION: SessionSummary = {
  id: "session-1",
  title: "Fix E1042",
  created_at: "2026-11-28T08:00:00Z",
  updated_at: "2026-11-28T09:00:00Z",
  message_count: 2,
}

export const SESSION_DETAIL: SessionDetail = {
  ...SESSION,
  messages: [
    {
      role: "human",
      agent: null,
      sources: [],
      trace: [],
      content: "How do I fix E1042?",
    },
    {
      role: "ai",
      agent: "rag",
      sources: [SOURCE],
      trace: [TRACE_EVENT],
      content: "Restart the ingest worker after draining the queue. [1]",
    },
  ],
}

export const DOCUMENT: DocumentSummary = {
  id: "d1",
  title: "runbook.md",
  size_bytes: 2048,
  chunk_count: 3,
  created_at: "2026-11-28T07:00:00Z",
}

export const LISTING: KnowledgeListing = {
  documents: [DOCUMENT],
  usage: {
    used_bytes: 2048,
    max_bytes: 2097152,
    max_file_bytes: 524288,
    max_upload_bytes: 8388608,
  },
}

/** Frames of a successful chat run over /api/chat/stream. */
export const CHAT_FRAMES: { event: string; data: unknown }[] = [
  { event: "session", data: { id: "session-1", title: "Fix E1042", new: false } },
  { event: "trace", data: TRACE_EVENT },
  { event: "chunk", data: { text: "Restart the " } },
  { event: "chunk", data: { text: "ingest worker." } },
  {
    event: "answer",
    data: { content: "Restart the ingest worker. [1]", agent: "rag", sources: [SOURCE] },
  },
]

/** Builds an SSE response body from event/data pairs. */
export function sseBody(frames: { event: string; data: unknown }[]): string {
  return frames.map((frame) => `event: ${frame.event}\ndata: ${JSON.stringify(frame.data)}\n\n`).join("")
}

export function chatStreamResponse(frames: { event: string; data: unknown }[]): Response {
  return new HttpResponse(sseBody(frames), {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  })
}

export const handlers = [
  http.get("/api/health", () =>
    HttpResponse.json({ status: "ok", environment: "local", version: "test" }),
  ),
  http.get("/api/auth/me", () => HttpResponse.json(ADMIN)),
  http.post("/api/auth/login", async ({ request }) => {
    const body = (await request.json()) as { name?: string; password?: string }
    if (body.name === "admin" && body.password === "correct-horse-battery") {
      return HttpResponse.json(ADMIN)
    }
    return HttpResponse.json({ detail: "Wrong name or password." }, { status: 401 })
  }),
  http.post("/api/auth/guest", () => HttpResponse.json(GUEST)),
  http.post("/api/auth/logout", () => new HttpResponse(null, { status: 204 })),
  http.get("/api/sessions", () => HttpResponse.json([SESSION])),
  http.get("/api/sessions/:id", ({ params }) =>
    params.id === SESSION.id
      ? HttpResponse.json(SESSION_DETAIL)
      : HttpResponse.json({ detail: "No such conversation." }, { status: 404 }),
  ),
  http.patch("/api/sessions/:id", async ({ request }) => {
    const body = (await request.json()) as { title?: string }
    if (body.title === undefined || body.title.trim() === "") {
      return HttpResponse.json({ detail: "Title must not be empty." }, { status: 422 })
    }
    return HttpResponse.json({ ...SESSION, title: body.title })
  }),
  http.delete("/api/sessions/:id", () => new HttpResponse(null, { status: 204 })),
  http.get("/api/chat/stream", () => chatStreamResponse(CHAT_FRAMES)),
  http.get("/api/knowledge", () => HttpResponse.json(LISTING)),
  http.post("/api/knowledge", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>
    const isText = "content" in body
    const frames = [
      { event: "trace", data: TRACE_EVENT },
      {
        event: "document",
        data: {
          document: { ...DOCUMENT, title: isText ? "notes.md" : "report.pdf" },
          usage: LISTING.usage,
        },
      },
    ]
    return chatStreamResponse(frames)
  }),
  http.post("/api/knowledge/url", () =>
    chatStreamResponse([
      { event: "trace", data: TRACE_EVENT },
      { event: "document", data: { document: DOCUMENT, usage: LISTING.usage } },
    ]),
  ),
  http.delete("/api/knowledge/:id", () => new HttpResponse(null, { status: 204 })),
]

export const server = setupServer(...handlers)
