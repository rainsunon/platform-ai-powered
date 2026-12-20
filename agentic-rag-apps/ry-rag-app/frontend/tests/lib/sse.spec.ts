import { describe, expect, it } from "vitest"

import { parseSseChunk } from "@/lib/sse"

describe("parseSseChunk", () => {
  it("parses complete frames", () => {
    const { frames, rest } = parseSseChunk(
      'event: chunk\ndata: {"text":"hi"}\n\nevent: answer\ndata: {"content":"hi"}\n\n',
    )
    expect(frames).toEqual([
      { event: "chunk", data: '{"text":"hi"}' },
      { event: "answer", data: '{"content":"hi"}' },
    ])
    expect(rest).toBe("")
  })

  it("keeps an incomplete frame as the remainder", () => {
    const { frames, rest } = parseSseChunk('event: chunk\ndata: {"te')
    expect(frames).toEqual([])
    expect(rest).toBe('event: chunk\ndata: {"te')
  })

  it("continues from a carried-over remainder", () => {
    const first = parseSseChunk('event: chunk\ndata: {"text":"hi"}\n\nevent: trace\ndata: {"a"')
    const second = parseSseChunk(first.rest + ':1}\n\n')
    expect(second.frames).toEqual([{ event: "trace", data: '{"a":1}' }])
  })

  it("ignores keep-alive comment frames", () => {
    const { frames } = parseSseChunk(": keep-alive\n\nevent: chunk\ndata: 1\n\n")
    expect(frames).toEqual([{ event: "chunk", data: "1" }])
  })

  it("defaults the event name to message", () => {
    const { frames } = parseSseChunk("data: 42\n\n")
    expect(frames).toEqual([{ event: "message", data: "42" }])
  })
})
