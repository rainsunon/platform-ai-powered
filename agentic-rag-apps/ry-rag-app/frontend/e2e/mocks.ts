import type { Page } from "@playwright/test"

export const ADMIN = {
  entity_id: "e-admin",
  entity_type: "admin",
  name: "admin",
  role: "admin",
  expires_at: "2026-12-01T00:00:00Z",
}

export const SESSION = {
  id: "session-1",
  title: "Fix E1042",
  created_at: "2026-11-28T08:00:00Z",
  updated_at: "2026-11-28T09:00:00Z",
  message_count: 2,
}

export const SESSION_DETAIL = {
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
      sources: [
        {
          index: 1,
          document_id: "d1",
          title: "runbook.md",
          chunk_index: 0,
          section: "Recovery",
          score: 7.5,
          excerpt: "Restart the ingest worker after draining the queue.",
        },
      ],
      trace: [],
      content: "Restart the ingest worker after draining the queue. [1]",
    },
  ],
}

export const TRACE_EVENT = {
  type: "model_invoked",
  label: "qwen3.5:9b",
  timestamp: "2026-11-29T07:00:00Z",
  payload: { tokens: 12 },
  span_id: "span-1",
  parent_id: null,
  duration_ms: 320.5,
}

export const DOCUMENT = {
  id: "d1",
  title: "runbook.md",
  size_bytes: 2048,
  chunk_count: 3,
  created_at: "2026-11-28T07:00:00Z",
}

export const USAGE = {
  used_bytes: 2048,
  max_bytes: 2097152,
  max_file_bytes: 524288,
  max_upload_bytes: 8388608,
}

export function sse(frames: { event: string; data: unknown }[]): string {
  return frames.map((f) => `event: ${f.event}\ndata: ${JSON.stringify(f.data)}\n\n`).join("")
}

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
})
const sseResponse = (frames: { event: string; data: unknown }[]) => ({
  status: 200,
  contentType: "text/event-stream",
  body: sse(frames),
})

// Route matchers. Regexes are anchored so query strings (e.g. ?stream=true)
// match but sibling paths (e.g. /api/knowledge/url) do not.
const ENDPOINT = {
  me: /\/api\/auth\/me(\?|$)/,
  login: /\/api\/auth\/login(\?|$)/,
  guest: /\/api\/auth\/guest(\?|$)/,
  logout: /\/api\/auth\/logout(\?|$)/,
  sessions: /\/api\/sessions(\?|$)/,
  sessionItem: /\/api\/sessions\/[^/?]+(\?|$)/,
  chatStream: /\/api\/chat\/stream(\?|$)/,
  knowledge: /\/api\/knowledge(\?|$)/,
  knowledgeUrl: /\/api\/knowledge\/url(\?|$)/,
  knowledgeItem: /\/api\/knowledge\/[^/?]+(\?|$)/,
}

/** Installs the default mocked backend on a page: signed in, one conversation, one document. */
export async function mockBackend(page: Page): Promise<void> {
  await page.route(ENDPOINT.me, (route) => route.fulfill(json(ADMIN)))
  await page.route(ENDPOINT.logout, (route) => route.fulfill({ status: 204, body: "" }))
  await page.route(ENDPOINT.sessions, (route) => route.fulfill(json([SESSION])))
  await page.route(ENDPOINT.sessionItem, (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill(json(SESSION_DETAIL))
    }
    if (route.request().method() === "DELETE") {
      return route.fulfill({ status: 204, body: "" })
    }
    const body: { title?: string } = JSON.parse(route.request().postData() ?? "{}")
    return route.fulfill(json({ ...SESSION, title: body.title ?? "Renamed title" }))
  })
  await page.route(ENDPOINT.knowledgeItem, (route) => route.fulfill({ status: 204, body: "" }))
  await page.route(ENDPOINT.knowledge, (route) =>
    route.fulfill(
      route.request().method() === "GET"
        ? json({ documents: [DOCUMENT], usage: USAGE })
        : sseResponse([
            { event: "trace", data: TRACE_EVENT },
            {
              event: "document",
              data: { document: { ...DOCUMENT, title: "notes.md" }, usage: USAGE },
            },
          ]),
    ),
  )
  // Registered after the catch-all so /api/knowledge/url takes precedence.
  await page.route(ENDPOINT.knowledgeUrl, (route) =>
    route.fulfill(sseResponse([{ event: "document", data: { document: DOCUMENT, usage: USAGE } }])),
  )
}

/** Mocks the chat stream with a successful rag run. */
export async function mockChatStream(page: Page): Promise<void> {
  await page.route(ENDPOINT.chatStream, (route) =>
    route.fulfill(
      sseResponse([
        { event: "session", data: { id: "session-1", title: "Fix E1042", new: false } },
        { event: "trace", data: TRACE_EVENT },
        { event: "chunk", data: { text: "Restart the " } },
        { event: "chunk", data: { text: "ingest worker. [1]" } },
        {
          event: "answer",
          data: {
            content: "Restart the ingest worker. [1]",
            agent: "rag",
            sources: SESSION_DETAIL.messages[1]?.sources ?? [],
          },
        },
      ]),
    ),
  )
}

export { ENDPOINT }
