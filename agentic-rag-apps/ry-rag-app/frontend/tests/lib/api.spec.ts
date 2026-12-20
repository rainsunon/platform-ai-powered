import { http, HttpResponse } from "msw"
import { describe, expect, it } from "vitest"

import { apiClient, ApiError, UnauthorizedError } from "@/lib/api"
import { server } from "../msw-server"
import { ADMIN, LISTING, SESSION } from "../msw-server"

describe("apiClient", () => {
  it("gets the current identity", async () => {
    await expect(apiClient.me()).resolves.toEqual(ADMIN)
  })

  it("logs in with name and password", async () => {
    await expect(apiClient.login("admin", "correct-horse-battery")).resolves.toEqual(ADMIN)
  })

  it("throws UnauthorizedError on 401", async () => {
    const error = await apiClient.login("admin", "wrong").catch((e: unknown) => e)
    expect(error).toBeInstanceOf(UnauthorizedError)
    expect((error as UnauthorizedError).status).toBe(401)
  })

  it("throws ApiError with the detail message on 404", async () => {
    const error = await apiClient.getSession("missing").catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(404)
    expect((error as ApiError).message).toBe("No such conversation.")
  })

  it("lists sessions as a bare array", async () => {
    await expect(apiClient.listSessions()).resolves.toEqual([SESSION])
  })

  it("reads a session detail with messages", async () => {
    const detail = await apiClient.getSession(SESSION.id)
    expect(detail.messages).toHaveLength(2)
    expect(detail.messages[1]?.sources[0]?.title).toBe("runbook.md")
  })

  it("renames a session", async () => {
    await expect(apiClient.renameSession(SESSION.id, "New title")).resolves.toMatchObject({
      id: SESSION.id,
      title: "New title",
    })
  })

  it("lists knowledge documents with usage", async () => {
    await expect(apiClient.listKnowledge()).resolves.toEqual(LISTING)
  })

  it("deletes a session and resolves on 204", async () => {
    await expect(apiClient.deleteSession(SESSION.id)).resolves.toBeUndefined()
  })

  it("login posts name and password as JSON", async () => {
    let captured: { name: string; password: string } | null = null
    server.use(
      http.post("/api/auth/login", async ({ request }) => {
        captured = (await request.json()) as { name: string; password: string }
        return HttpResponse.json(ADMIN)
      }),
    )
    await apiClient.login("admin", "pw")
    expect(captured).toEqual({ name: "admin", password: "pw" })
  })
})
