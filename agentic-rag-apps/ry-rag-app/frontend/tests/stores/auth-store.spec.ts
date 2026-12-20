import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, it } from "vitest"

import { server } from "../msw-server"
import { ADMIN } from "../msw-server"
import { useAuthStore } from "@/stores/auth-store"

beforeEach(() => {
  useAuthStore.setState({ identity: null, booting: false, signingIn: false, error: null })
})

describe("auth store", () => {
  it("boots into the app when a session cookie is valid", async () => {
    await useAuthStore.getState().boot()
    expect(useAuthStore.getState().identity).toEqual(ADMIN)
    expect(useAuthStore.getState().booting).toBe(false)
  })

  it("boots to the gate on 401", async () => {
    server.use(http.get("/api/auth/me", () => HttpResponse.json({ detail: "expired" }, { status: 401 })))
    await useAuthStore.getState().boot()
    expect(useAuthStore.getState().identity).toBeNull()
    expect(useAuthStore.getState().booting).toBe(false)
  })

  it("signs in with valid credentials", async () => {
    await useAuthStore.getState().login("admin", "correct-horse-battery")
    expect(useAuthStore.getState().identity).toEqual(ADMIN)
    expect(useAuthStore.getState().error).toBeNull()
  })

  it("keeps the gate and shows the error on invalid credentials", async () => {
    const error = await useAuthStore.getState().login("admin", "wrong").catch(() => "rejected")
    expect(error).toBe("rejected")
    expect(useAuthStore.getState().identity).toBeNull()
    expect(useAuthStore.getState().error).toBe("Wrong name or password.")
  })

  it("signs in as a guest", async () => {
    await useAuthStore.getState().guest()
    expect(useAuthStore.getState().identity?.role).toBe("guest")
  })

  it("expire drops the identity without touching the server", async () => {
    useAuthStore.setState({ identity: ADMIN })
    useAuthStore.getState().expire()
    expect(useAuthStore.getState().identity).toBeNull()
  })

  it("logout clears the identity even when the call fails", async () => {
    server.use(http.post("/api/auth/logout", () => HttpResponse.json({ detail: "no" }, { status: 500 })))
    useAuthStore.setState({ identity: ADMIN })
    await useAuthStore.getState().logout()
    expect(useAuthStore.getState().identity).toBeNull()
  })
})
