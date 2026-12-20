# RY-RAG frontend

React 19 interface for the FastAPI backend: sign in, chat with the deep and RAG agents over Server-Sent Events, upload documents, and watch every run traced live.

## Stack

| Area | Technology |
|---|---|
| Framework | React 19, Vite 8, TypeScript |
| State | Zustand stores (`src/stores/`) |
| Styling | Tailwind CSS 4, shadcn/ui (new-york) on Radix primitives |
| HTTP/SSE | Typed `fetch` client (`src/lib/api.ts`) and a stream parser (`src/lib/sse.ts`) |
| Unit tests | Vitest + Testing Library + MSW (`tests/`) |
| E2E | Playwright (`e2e/`) |

## Development

```bash
npm install
npm run dev          # http://127.0.0.1:5173, proxies /api to 127.0.0.1:8000
```

Start the backend first (Docker or uvicorn, see the repository's `docs/SETUP.md`). The dev server proxies `/api` to `http://127.0.0.1:8000`, so cookies and streams work same-origin with no CORS.

```bash
npm run test         # unit tests (61), mocked backend, no server needed
npm run test:watch
npm run e2e          # Playwright (22), mocked backend, no server needed
npm run typecheck
npm run lint
npm run build
```

Both suites mock the backend (MSW for Vitest, `page.route` for Playwright), so they run without Docker, Ollama or the Python server. To exercise the real stack end to end, start the backend and remove the route mocks from `e2e/mocks.ts`.

## Backend API settings

The frontend uses **same-origin relative URLs** plus a Vite dev proxy — there is no hardcoded backend host:

1. **API base path** — `src/lib/api.ts`: every call is `fetch(\`/api${path}\`)`, so it resolves against whatever origin serves the page. Streams (`/api/chat/stream`, `/api/knowledge?stream=true`) in `src/lib/streams.ts` are the same.

2. **Cookie auth** — the backend's HttpOnly session cookie (`ry-rag_session`, the Python backend's own name) is sent automatically by same-origin fetch (fetch's default `credentials: "same-origin"`); no token header exists.

3. **Dev proxy** — `vite.config.ts`:
   ```ts
   server: {
     host: "127.0.0.1",
     port: 5173,
     proxy: { "/api": { target: "http://127.0.0.1:8000", changeOrigin: true } },
   }
   ```
   So with `npm run dev`, `/api/*` is forwarded to the FastAPI backend at `127.0.0.1:8000` — no CORS needed. If your backend runs elsewhere, change `target` here.

4. **Body/headers** — the `api()` wrapper sets `Content-Type: application/json` when a body is present. Note the knowledge upload is a JSON body (`content` or `content_base64`), not multipart, and the chat stream is a GET with `message`/`session_id`/`agent` query params.

In tests the same `/api` paths are intercepted (MSW for Vitest, `page.route` for Playwright), so no backend is required.

## What the UI covers

- **Gate** — password sign-in, guest sign-in, backend error display; a 401 anywhere drops back to the gate.
- **Chat** — agent choice (deep/RAG, persisted), streamed answers with citations behind `1 citation`, stop button that aborts the run, live trace panel for every model call, tool call and security check.
- **Sessions** — list, open, rename, delete, new chat.
- **Knowledge** — list with storage usage bar, file upload (text as `content`, PDF/DOCX as `content_base64`) with client-side size pre-checks, URL import, delete.

## Layout

```
src/
  lib/        api client, SSE parser, stream helpers, formatters, storage
  types/      backend DTOs
  stores/     zustand: auth, sessions, chat, knowledge, trace
  components/ ui/ (shadcn), gate, app shell, sidebar, chat, trace panel
e2e/          Playwright specs + shared route mocks
tests/        Vitest specs + shared MSW handlers
```

The SSE endpoints are consumed with `fetch` + `ReadableStream` rather than `EventSource`, so the stop button can abort a chat run mid-flight and the knowledge upload can be a POST with a JSON body (`?stream=true`).
