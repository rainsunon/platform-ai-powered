/** Typed client for the FastAPI backend (same-origin, cookie auth). */

import type {
  DocumentSummary,
  Health,
  Identity,
  KnowledgeListing,
  Role,
  SessionDetail,
  SessionSummary,
  TraceEvent,
} from "@/types/api"

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

/** Thrown by {@link api} on 401 so stores can drop the session. */
export class UnauthorizedError extends ApiError {
  constructor(message = "Not signed in") {
    super(401, message)
    this.name = "UnauthorizedError"
  }
}

async function readDetail(response: Response): Promise<string> {
  const raw = await response.text()
  if (!raw) {
    return response.statusText
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === "object" && parsed !== null && "detail" in parsed) {
      const detail = (parsed as { detail: unknown }).detail
      if (typeof detail === "string") {
        return detail
      }
    }
  } catch {
    // Not JSON; fall through to the raw text.
  }
  return raw
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<{ response: Response; value: T }> {
  const headers = new Headers(options.headers)
  if (options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }
  const response = await fetch(`/api${path}`, { ...options, headers })
  if (response.status === 401) {
    throw new UnauthorizedError(await readDetail(response))
  }
  if (!response.ok) {
    throw new ApiError(response.status, await readDetail(response))
  }
  if (response.status === 204) {
    return { response, value: undefined as T }
  }
  const value = (await response.json()) as T
  return { response, value }
}

export const apiClient = {
  health: () =>
    fetch("/api/health").then(async (response) => {
      if (!response.ok) throw new ApiError(response.status, await readDetail(response))
      return (await response.json()) as Health
    }),

  me: () => api<Identity>("/auth/me").then(({ value }) => value),

  login: (name: string, password: string, role?: Role) =>
    api<Identity>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ name, password, ...(role !== undefined ? { role } : {}) }),
    }).then(({ value }) => value),

  guest: () => api<Identity>("/auth/guest", { method: "POST" }).then(({ value }) => value),

  logout: () =>
    fetch("/api/auth/logout", { method: "POST" }).then(async (response) => {
      if (!response.ok) throw new ApiError(response.status, await readDetail(response))
    }),

  createEntity: (type: "admin" | "user", name: string, password: string) =>
    api<{ id: string; type: string; name: string }>("/iam/entities", {
      method: "POST",
      body: JSON.stringify({ type, name, password }),
    }).then(({ value }) => value),

  listSessions: () => api<SessionSummary[]>("/sessions").then(({ value }) => value),

  getSession: (sessionId: string) =>
    api<SessionDetail>(`/sessions/${sessionId}`).then(({ value }) => value),

  renameSession: (sessionId: string, title: string) =>
    api<SessionSummary>(`/sessions/${sessionId}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }).then(({ value }) => value),

  deleteSession: (sessionId: string) =>
    api<void>(`/sessions/${sessionId}`, { method: "DELETE" }).then(({ value }) => value),

  listKnowledge: () =>
    api<KnowledgeListing>("/knowledge").then(({ value }) => value),

  deleteDocument: (documentId: string) =>
    api<void>(`/knowledge/${documentId}`, { method: "DELETE" }).then(({ value }) => value),

  documentTrace: (documentId: string) =>
    api<{ document: DocumentSummary; trace: TraceEvent[] }>(`/knowledge/${documentId}/trace`).then(
      ({ value }) => value,
    ),
}

export { readDetail }
