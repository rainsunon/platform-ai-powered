import { http, HttpResponse } from "msw"
import { describe, expect, it } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import App from "@/App"
import { server } from "../msw-server"
import { ADMIN, GUEST, SESSION } from "../msw-server"
import { useAuthStore } from "@/stores/auth-store"

function signedOut() {
  server.use(http.get("/api/auth/me", () => HttpResponse.json({ detail: "no" }, { status: 401 })))
}

describe("App gate", () => {
  it("boots straight into the app with a valid session", async () => {
    render(<App />)
    await waitFor(() => {
      expect(useAuthStore.getState().identity).toEqual(ADMIN)
    })
    expect(await screen.findByRole("region", { name: "Conversations" })).toBeVisible()
  })

  it("shows the gate when signed out", async () => {
    signedOut()
    render(<App />)
    expect(await screen.findByText("RY-RAG")).toBeVisible()
    expect(await screen.findByLabelText(/Name/)).toBeVisible()
  })

  it("signs in with valid credentials and enters the app", async () => {
    signedOut()
    render(<App />)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/Name/), "admin")
    await user.type(screen.getByLabelText(/Password/), "correct-horse-battery")
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    await waitFor(() => {
      expect(useAuthStore.getState().identity).toEqual(ADMIN)
    })
    expect(await screen.findByText(SESSION.title)).toBeVisible()
  })

  it("shows the backend error on wrong credentials", async () => {
    signedOut()
    render(<App />)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/Name/), "admin")
    await user.type(screen.getByLabelText(/Password/), "wrong")
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong name or password.")
  })

  it("continues as a guest", async () => {
    signedOut()
    render(<App />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: /Continue as guest/ }))
    await waitFor(() => {
      expect(useAuthStore.getState().identity).toEqual(GUEST)
    })
    expect(await screen.findByText(/guest/i)).toBeVisible()
  })
})
