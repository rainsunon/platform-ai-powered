import { expect, test } from "@playwright/test"

import { DOCUMENT, ENDPOINT, mockBackend, TRACE_EVENT, USAGE } from "./mocks"

test.beforeEach(async ({ page }) => {
  await mockBackend(page)
  await page.goto("/")
  await expect(page.getByRole("region", { name: "Documents" })).toBeVisible()
})

test("lists documents with storage usage", async ({ page }) => {
  await expect(page.getByText("runbook.md")).toBeVisible()
  await expect(page.getByText(/3 chunks/)).toBeVisible()
  await expect(page.getByText("2.0 KiB of 2.0 MiB")).toBeVisible()
  const bar = page.getByRole("progressbar")
  await expect(bar).toHaveAttribute("aria-valuenow", "2048")
})

test("uploads a text file and lists the ingested document", async ({ page }) => {
  await page.setInputFiles('input[type="file"]', {
    name: "notes.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("restart the worker after draining the queue", "utf8"),
  })
  await expect(page.getByText("notes.md", { exact: true })).toBeVisible()
  // Ingestion is traced too.
  await expect(page.getByText("model_invoked")).toBeVisible()
})

test("uploading over the limit is refused client-side", async ({ page }) => {
  const big = Buffer.alloc(8 * 1024 * 1024 + 1, 97)
  await page.setInputFiles('input[type="file"]', {
    name: "big.md",
    mimeType: "text/markdown",
    buffer: big,
  })
  await expect(page.getByRole("alert")).toHaveText("The file is larger than the upload limit")
})

test("imports a page by URL", async ({ page }) => {
  await page.route(ENDPOINT.knowledgeUrl, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: `event: document\ndata: ${JSON.stringify({
        document: { id: "d4", title: "Vendor docs", size_bytes: 512, chunk_count: 1, created_at: "2026-11-29T07:00:00Z" },
        usage: { used_bytes: 2560, max_bytes: 2097152, max_file_bytes: 524288, max_upload_bytes: 8388608 },
      })}\n\n`,
    }),
  )
  await page.getByRole("button", { name: "Link" }).click()
  await page.getByLabel("Page URL").fill("https://example.com/docs")
  await page.getByRole("button", { name: "Import", exact: true }).click()
  await expect(page.getByText("Vendor docs")).toBeVisible()
})

test("deletes a document", async ({ page }) => {
  let deleted = false
  await page.route(ENDPOINT.knowledge, (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          deleted ? { documents: [], usage: USAGE } : { documents: [DOCUMENT], usage: USAGE },
        ),
      })
    }
    return route.fulfill({ status: 200, contentType: "text/event-stream", body: "" })
  })
  await page.route(ENDPOINT.knowledgeItem, (route) => {
    deleted = true
    return route.fulfill({ status: 204, body: "" })
  })
  await page.getByText("runbook.md").hover()
  await page.getByRole("button", { name: "Delete runbook.md" }).click()
  await expect(page.getByText("No documents yet.")).toBeVisible()
})

test("shows the ingestion error from the stream", async ({ page }) => {
  await page.route(ENDPOINT.knowledge, (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          documents: [],
          usage: { used_bytes: 0, max_bytes: 2097152, max_file_bytes: 524288, max_upload_bytes: 8388608 },
        }),
      })
    }
    return route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: `event: error\ndata: ${JSON.stringify({ status: 415, detail: "Unsupported format" })}\n\nevent: trace\ndata: ${JSON.stringify(TRACE_EVENT)}\n\n`,
    })
  })
  await page.setInputFiles('input[type="file"]', {
    name: "weird.xyz",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("binary", "utf8"),
  })
  await expect(page.getByRole("alert")).toHaveText("Unsupported format")
})
