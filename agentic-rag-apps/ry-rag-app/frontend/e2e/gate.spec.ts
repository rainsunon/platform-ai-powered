import { expect, test } from "@playwright/test"

import { ADMIN, ENDPOINT, mockBackend, mockChatStream } from "./mocks"

test.beforeEach(async ({ page }) => {
  await mockBackend(page)
  await mockChatStream(page)
})

test("a signed-out visitor lands on the gate", async ({ page }) => {
  await page.route(ENDPOINT.me, (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: '{"detail":"expired"}' }),
  )
  await page.goto("/")
  await expect(page.getByText("RY-RAG", { exact: true })).toBeVisible()
  await expect(page.getByLabel("Name")).toBeVisible()
  await expect(page.getByLabel("Password")).toBeVisible()
  await expect(page.getByRole("button", { name: "Continue as guest" })).toBeVisible()
})

test("wrong credentials show the backend error and stay on the gate", async ({ page }) => {
  await page.route(ENDPOINT.me, (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: '{"detail":"expired"}' }),
  )
  await page.route(ENDPOINT.login, (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: '{"detail":"Wrong name or password."}' }),
  )
  await page.goto("/")
  await page.getByLabel("Name").fill("admin")
  await page.getByLabel("Password").fill("wrong-password")
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("alert")).toHaveText("Wrong name or password.")
  await expect(page.getByLabel("Name")).toBeVisible()
})

test("signing in with valid credentials enters the app", async ({ page }) => {
  await page.route(ENDPOINT.me, (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: '{"detail":"expired"}' }),
  )
  await page.route(ENDPOINT.login, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(ADMIN),
    }),
  )
  await page.goto("/")
  await page.getByLabel("Name").fill("admin")
  await page.getByLabel("Password").fill("correct-horse-battery")
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("region", { name: "Conversations" })).toBeVisible()
  await expect(page.getByRole("region", { name: "Documents" })).toBeVisible()
})

test("continuing as a guest enters the app", async ({ page }) => {
  await page.route(ENDPOINT.me, (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: '{"detail":"expired"}' }),
  )
  await page.route(ENDPOINT.guest, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        entity_id: "e-guest",
        entity_type: "guest",
        name: "guest",
        role: "guest",
        expires_at: "2026-12-01T00:00:00Z",
      }),
    }),
  )
  await page.goto("/")
  await page.getByRole("button", { name: "Continue as guest" }).click()
  await expect(page.getByRole("region", { name: "Conversations" })).toBeVisible()
  await expect(page.getByText("guest", { exact: true })).toBeVisible()
})

test("an expired session mid-use drops back to the gate", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("region", { name: "Conversations" })).toBeVisible()
  // The next me() pre-flight (before a chat run) reports the session expired.
  await page.route(ENDPOINT.me, (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: '{"detail":"expired"}' }),
  )
  await page.getByRole("textbox", { name: "Message" }).fill("hello?")
  await page.keyboard.press("Enter")
  await expect(page.getByLabel("Name")).toBeVisible({ timeout: 10_000 })
})
