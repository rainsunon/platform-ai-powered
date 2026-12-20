/** Versioned localStorage access (schema-checked, never throws). */

const PREFIX = "ry-rag.frontend."

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (raw === null) {
      return fallback
    }
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === "object" && parsed !== null && "version" in parsed) {
      return parsed as T
    }
  } catch {
    // Corrupt or unavailable storage; fall back to the default.
  }
  return fallback
}

export function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Storage full or unavailable; preference is best-effort.
  }
}
