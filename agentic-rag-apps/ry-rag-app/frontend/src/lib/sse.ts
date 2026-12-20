/**
 * Server-sent-events parsing over fetch, so streams can be aborted mid-flight
 * (the stop button) and POST bodies can be streamed (knowledge upload).
 */

export type SseFrame = { event: string; data: string }

/** Parses one SSE buffer segment; returns complete frames plus the remainder. */
export function parseSseChunk(buffer: string): { frames: SseFrame[]; rest: string } {
  const frames: SseFrame[] = []
  let rest = buffer
  for (;;) {
    const boundary = rest.indexOf("\n\n")
    if (boundary === -1) {
      break
    }
    const block = rest.slice(0, boundary)
    rest = rest.slice(boundary + 2)
    let event = "message"
    const dataLines: string[] = []
    let meaningful = false
    for (const line of block.split("\n")) {
      if (line.startsWith(":")) {
        continue // comment line, e.g. ": keep-alive"
      }
      if (line.startsWith("event:")) {
        event = line.slice("event:".length).trim()
        meaningful = true
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice("data:".length).trim())
        meaningful = true
      }
    }
    if (!meaningful) {
      continue // comment-only frame
    }
    frames.push({ event, data: dataLines.join("\n") })
  }
  return { frames, rest }
}

export async function consumeSse(
  response: Response,
  onEvent: (frame: SseFrame) => void,
): Promise<void> {
  if (!response.ok || response.body === null) {
    throw new Error(`stream request failed with status ${response.status}`)
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    buffer += decoder.decode(value, { stream: true })
    const { frames, rest } = parseSseChunk(buffer)
    buffer = rest
    for (const frame of frames) {
      onEvent(frame)
    }
  }
}
