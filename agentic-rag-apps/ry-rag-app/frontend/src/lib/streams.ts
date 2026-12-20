/** Chat and knowledge stream helpers over the backend's SSE endpoints. */

import { ApiError, UnauthorizedError, readDetail } from "@/lib/api"
import { consumeSse, type SseFrame } from "@/lib/sse"
import type {
  AgentName,
  ChatStreamEvent,
  UploadDocumentEvent,
} from "@/types/api"

function parseChatFrame(frame: SseFrame): ChatStreamEvent | null {
  try {
    return { event: frame.event, data: JSON.parse(frame.data) } as ChatStreamEvent
  } catch {
    return null
  }
}

function parseUploadFrame(frame: SseFrame): UploadDocumentEvent | null {
  try {
    return { event: frame.event, data: JSON.parse(frame.data) } as UploadDocumentEvent
  } catch {
    return null
  }
}

async function openStream(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(path, init)
  if (response.status === 401) {
    throw new UnauthorizedError(await readDetail(response))
  }
  if (!response.ok) {
    throw new ApiError(response.status, await readDetail(response))
  }
  return response
}

export type ChatStreamHandlers = {
  onEvent: (event: ChatStreamEvent) => void
  signal?: AbortSignal
}

export async function streamChat(
  message: string,
  options: {
    sessionId?: string
    agent: AgentName
    signal?: AbortSignal
    onEvent: (event: ChatStreamEvent) => void
  },
): Promise<void> {
  const params = new URLSearchParams({ message, agent: options.agent })
  if (options.sessionId !== undefined) {
    params.set("session_id", options.sessionId)
  }
  // EventSource cannot send errors for non-2xx after open; fetch-based streaming
  // surfaces auth/authorization failures as ordinary errors before the stream.
  const meResponse = await fetch("/api/auth/me")
  if (meResponse.status === 401) {
    throw new UnauthorizedError(await readDetail(meResponse))
  }
  const response = await openStream(`/api/chat/stream?${params}`, {
    signal: options.signal,
  })
  await consumeSse(response, (frame) => {
    const event = parseChatFrame(frame)
    if (event !== null) {
      options.onEvent(event)
    }
  })
}

export type KnowledgeUpload =
  | { title: string; content: string; content_type?: string }
  | { title: string; content_base64: string; content_type?: string }

export async function uploadKnowledgeStream(
  body: KnowledgeUpload,
  handlers: { signal?: AbortSignal; onEvent: (event: UploadDocumentEvent) => void },
): Promise<void> {
  const response = await openStream("/api/knowledge?stream=true", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: handlers.signal,
  })
  await consumeSse(response, (frame) => {
    const event = parseUploadFrame(frame)
    if (event !== null) {
      handlers.onEvent(event)
    }
  })
}

export async function importKnowledgeUrlStream(
  body: { url: string; title?: string },
  handlers: { signal?: AbortSignal; onEvent: (event: UploadDocumentEvent) => void },
): Promise<void> {
  const response = await openStream("/api/knowledge/url?stream=true", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: handlers.signal,
  })
  await consumeSse(response, (frame) => {
    const event = parseUploadFrame(frame)
    if (event !== null) {
      handlers.onEvent(event)
    }
  })
}
