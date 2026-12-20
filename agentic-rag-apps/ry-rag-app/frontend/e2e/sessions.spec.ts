import { expect, test } from "@playwright/test"

import { mockBackend } from "./mocks"

test.beforeEach(async ({ page }) => {
  await mockBackend(page)
  await page.goto("/")
  await expect(page.getByRole("region", { name: "Conversations" })).toBeVisible()
})

test("the sidebar lists conversations", async ({ page }) => {
  await expect(page.getByText("Fix E1042", { exact: true })).toBeVisible()
})

test("opening a conversation loads its messages", async ({ page }) => {
  await page.getByText("Fix E1042", { exact: true }).click()
  await expect(page.getByTestId("message-human")).toContainText("How do I fix E1042?")
  await expect(page.getByTestId("message-ai")).toContainText(
    "Restart the ingest worker after draining the queue. [1]",
  )
})

test("renaming a conversation updates the sidebar", async ({ page }) => {
  await page.getByText("Fix E1042", { exact: true }).hover()
  await page.getByRole("button", { name: "Rename Fix E1042" }).click()
  await page.getByLabel("Conversation title").fill("Runbook questions")
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText("Runbook questions", { exact: true })).toBeVisible()
})

test("deleting a conversation removes it from the sidebar", async ({ page }) => {
  await page.getByText("Fix E1042", { exact: true }).hover()
  await page.getByRole("button", { name: "Delete Fix E1042" }).click()
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await expect(page.getByText("No conversations yet.")).toBeVisible()
})

test("new chat clears the transcript", async ({ page }) => {
  await page.getByText("Fix E1042", { exact: true }).click()
  await expect(page.getByTestId("message-ai")).toBeVisible()
  await page.getByRole("button", { name: "New" }).click()
  await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible()
})
