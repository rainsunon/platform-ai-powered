import { describe, expect, it } from "vitest"
import { render, screen } from "@testing-library/react"

import { DocumentList } from "@/components/sidebar/document-list"
import { useKnowledgeStore } from "@/stores/knowledge-store"
import { LISTING } from "../msw-server"

describe("DocumentList", () => {
  it("lists documents with size, chunks and the usage bar", () => {
    useKnowledgeStore.setState({
      documents: LISTING.documents,
      usage: LISTING.usage,
      loading: false,
      uploading: false,
      error: null,
    })
    render(<DocumentList />)
    expect(screen.getByText("runbook.md")).toBeVisible()
    expect(screen.getByText(/2\.0 KiB · 3 chunks/)).toBeVisible()
    const bar = screen.getByRole("progressbar")
    expect(bar).toHaveAttribute("aria-valuenow", "2048")
    expect(screen.getByText("2.0 KiB of 2.0 MiB")).toBeVisible()
  })

  it("shows an empty state and upload affordances when empty", () => {
    useKnowledgeStore.setState({
      documents: [],
      usage: null,
      loading: false,
      uploading: false,
      error: null,
    })
    render(<DocumentList />)
    expect(screen.getByText(/No documents yet/)).toBeVisible()
    expect(screen.getByRole("button", { name: /Upload/ })).toBeEnabled()
    expect(screen.getByRole("button", { name: /Link/ })).toBeEnabled()
  })

  it("shows the upload error", () => {
    useKnowledgeStore.setState({
      documents: [],
      usage: null,
      loading: false,
      uploading: false,
      error: "Unsupported format",
    })
    render(<DocumentList />)
    expect(screen.getByRole("alert")).toHaveTextContent("Unsupported format")
  })
})
