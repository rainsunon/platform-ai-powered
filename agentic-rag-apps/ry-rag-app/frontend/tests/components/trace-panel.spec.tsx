import { describe, expect, it } from "vitest"
import { render, screen } from "@testing-library/react"

import { TracePanel } from "@/components/trace/trace-panel"
import { useTraceStore } from "@/stores/trace-store"
import { TRACE_EVENT } from "../msw-server"

describe("TracePanel", () => {
  it("shows the idle hint before any run", () => {
    useTraceStore.setState({ label: null, events: [] })
    render(<TracePanel />)
    expect(screen.getByText(/Events from the next run appear here/)).toBeVisible()
    expect(screen.getByText("0 events")).toBeVisible()
  })

  it("renders events with type and duration", () => {
    useTraceStore.setState({ label: "Chat · rag agent", events: [TRACE_EVENT] })
    render(<TracePanel />)
    expect(screen.getByText("qwen3.5:9b")).toBeVisible()
    expect(screen.getByText("model_invoked")).toBeVisible()
    expect(screen.getByText("321 ms")).toBeVisible()
    expect(screen.getByText("1 event")).toBeVisible()
  })
})
