import { expect, test } from "@playwright/test"

import { ENDPOINT, mockBackend, mockChatStream } from "./mocks"

test.beforeEach(async ({ page }) => {
  await mockBackend(page)
  await mockChatStream(page)
  await page.goto("/")
  await expect(page.getByRole("region", { name: "Conversations" })).toBeVisible()
})

test("shows suggestions for a new chat", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible()
  await expect(page.getByText(/What do my documents say/)).toBeVisible()
})

test("asks a question and gets a streamed, cited answer", async ({ page }) => {
  await page.getByRole("textbox", { name: "Message" }).fill("How do I fix E1042?")
  await page.keyboard.press("Enter")

  await expect(page.getByTestId("message-human")).toContainText("How do I fix E1042?")
  await expect(page.getByTestId("message-ai")).toContainText("Restart the ingest worker. [1]")
  await expect(page.getByTestId("message-ai").getByText("rag", { exact: true })).toBeVisible()

  // Citations are listed behind the answer.
  await page.getByText("1 citation").click()
  await expect(page.getByTestId("message-ai").getByText("runbook.md")).toBeVisible()
  await expect(page.getByTestId("message-ai").getByText(/Restart the ingest worker after draining/)).toBeVisible()
})

test("the run is traced live in the trace panel", async ({ page }) => {
  await page.getByRole("textbox", { name: "Message" }).fill("How do I fix E1042?")
  await page.keyboard.press("Enter")
  await expect(page.getByText("model_invoked")).toBeVisible()
  await expect(page.getByText("1 event")).toBeVisible()
})

test("switching to the RAG agent persists across reloads", async ({ page }) => {
  await page.getByRole("radio", { name: "RAG" }).click()
  await expect(page.getByRole("radio", { name: "RAG" })).toBeChecked()
  await page.reload()
  await expect(page.getByRole("radio", { name: "RAG" })).toBeChecked()
})

test("a chat run updates the sidebar with the conversation", async ({ page }) => {
  await page.getByRole("textbox", { name: "Message" }).fill("How do I fix E1042?")
  await page.keyboard.press("Enter")
  await expect(page.getByText("Fix E1042", { exact: true })).toBeVisible()
})

test("an error frame surfaces the run error", async ({ page }) => {
  await page.route(ENDPOINT.chatStream, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: 'event: error\ndata: {"message":"ValueError: boom"}\n\n',
    }),
  )
  await page.getByRole("textbox", { name: "Message" }).fill("break")
  await page.keyboard.press("Enter")
  await expect(page.getByRole("alert")).toContainText("ValueError: boom")
})
