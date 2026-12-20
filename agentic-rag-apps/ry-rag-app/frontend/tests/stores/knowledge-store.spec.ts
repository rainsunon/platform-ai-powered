import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, it } from "vitest"

import { server } from "../msw-server"
import { DOCUMENT, LISTING } from "../msw-server"
import { useKnowledgeStore } from "@/stores/knowledge-store"

beforeEach(() => {
  useKnowledgeStore.setState({
    documents: [],
    usage: null,
    loading: false,
    uploading: false,
    error: null,
  })
})

describe("knowledge store", () => {
  it("loads documents and usage", async () => {
    await useKnowledgeStore.getState().load()
    const state = useKnowledgeStore.getState()
    expect(state.documents).toEqual([DOCUMENT])
    expect(state.usage).toEqual(LISTING.usage)
  })

  it("uploads a text file as content and lists the new document", async () => {
    let received: Record<string, unknown> | null = null
    server.use(
      http.post("/api/knowledge", async ({ request }) => {
        received = (await request.json()) as Record<string, unknown>
        return new HttpResponse(
          'event: document\ndata: {"document":{"id":"d2","title":"notes.md","size_bytes":10,"chunk_count":1,"created_at":"2026-11-29T07:00:00Z"},"usage":{"used_bytes":2058,"max_bytes":2097152,"max_file_bytes":524288,"max_upload_bytes":8388608}}\n\n',
          { status: 200, headers: { "Content-Type": "text/event-stream" } },
        )
      }),
    )
    const file = new File(["restart the worker"], "notes.md", { type: "text/markdown" })
    await useKnowledgeStore.getState().uploadFile(file)
    const state = useKnowledgeStore.getState()
    expect(received).toMatchObject({ title: "notes.md", content: "restart the worker" })
    expect(state.documents[0]?.title).toBe("notes.md")
    expect(state.uploading).toBe(false)
    expect(state.error).toBeNull()
  })

  it("uploads a binary file as content_base64", async () => {
    let received: Record<string, unknown> | null = null
    server.use(
      http.post("/api/knowledge", async ({ request }) => {
        received = (await request.json()) as Record<string, unknown>
        return new HttpResponse(
          'event: document\ndata: {"document":{"id":"d3","title":"report.pdf","size_bytes":4096,"chunk_count":2,"created_at":"2026-11-29T07:00:00Z"},"usage":{"used_bytes":4096,"max_bytes":2097152,"max_file_bytes":524288,"max_upload_bytes":8388608}}\n\n',
          { status: 200, headers: { "Content-Type": "text/event-stream" } },
        )
      }),
    )
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "report.pdf", {
      type: "application/pdf",
    })
    await useKnowledgeStore.getState().uploadFile(file)
    expect(received).toMatchObject({
      title: "report.pdf",
      content_base64: expect.any(String),
      content_type: "application/pdf",
    })
    expect((received?.content_base64 as string | undefined) ?? "").not.toContain("data:")
    expect(useKnowledgeStore.getState().documents[0]?.title).toBe("report.pdf")
  })

  it("refuses a file above the server-reported upload limit without sending it", async () => {
    useKnowledgeStore.setState({ usage: LISTING.usage })
    let called = false
    server.use(
      http.post("/api/knowledge", () => {
        called = true
        return new HttpResponse(null, { status: 201 })
      }),
    )
    const oversized = new File(["x".repeat(64)], "big.md", { type: "text/markdown" })
    Object.defineProperty(oversized, "size", { value: LISTING.usage.max_upload_bytes + 1 })
    await useKnowledgeStore.getState().uploadFile(oversized)
    expect(called).toBe(false)
    expect(useKnowledgeStore.getState().error).toBe("The file is larger than the upload limit")
  })

  it("shows the ingestion error frame from the stream", async () => {
    server.use(
      http.post("/api/knowledge", () =>
        new HttpResponse('event: error\ndata: {"status":415,"detail":"Unsupported format"}\n\n', {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        }),
      ),
    )
    const file = new File(["x"], "odd.doc", { type: "application/octet-stream" })
    await useKnowledgeStore.getState().uploadFile(file)
    expect(useKnowledgeStore.getState().error).toBe("Unsupported format")
    expect(useKnowledgeStore.getState().documents).toEqual([])
  })

  it("imports a URL and adds the document", async () => {
    let received: { url?: string } | null = null
    server.use(
      http.post("/api/knowledge/url", async ({ request }) => {
        received = (await request.json()) as { url?: string }
        return new HttpResponse(
          'event: document\ndata: {"document":{"id":"d4","title":"Page","size_bytes":100,"chunk_count":1,"created_at":"2026-11-29T07:00:00Z"},"usage":{"used_bytes":100,"max_bytes":2097152,"max_file_bytes":524288,"max_upload_bytes":8388608}}\n\n',
          { status: 200, headers: { "Content-Type": "text/event-stream" } },
        )
      }),
    )
    await useKnowledgeStore.getState().importUrl("https://example.com/docs")
    expect(received).toEqual({ url: "https://example.com/docs" })
    expect(useKnowledgeStore.getState().documents[0]?.title).toBe("Page")
  })

  it("deletes a document and reloads the listing", async () => {
    let deleted = false
    server.use(
      http.delete("/api/knowledge/:id", () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
      http.get("/api/knowledge", () =>
        HttpResponse.json(deleted ? { documents: [], usage: LISTING.usage } : LISTING),
      ),
    )
    await useKnowledgeStore.getState().load()
    expect(useKnowledgeStore.getState().documents).toEqual([DOCUMENT])
    await useKnowledgeStore.getState().remove(DOCUMENT.id)
    expect(useKnowledgeStore.getState().documents).toEqual([])
  })
})
