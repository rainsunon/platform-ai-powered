"""Bound request bodies before JSON/multipart parsing, including chunked input."""

from starlette.datastructures import Headers
from starlette.responses import JSONResponse


class RequestBodyLimitMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in {"POST", "PUT", "PATCH"}:
            await self.app(scope, receive, send)
            return
        limit = 128 * 1024

        async def reject():
            await JSONResponse(
                {"detail": {"code": "REQUEST_TOO_LARGE"}}, status_code=413
            )(scope, receive, send)

        length = Headers(scope=scope).get("content-length")
        if length and (
            not length.isascii() or not length.isdecimal() or int(length) > limit
        ):
            await reject()
            return
        chunks = []
        total = 0
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            total += len(message.get("body", b""))
            if total > limit:
                await reject()
                return
            chunks.append(message)
            if not message.get("more_body", False):
                break
        index = 0

        async def replay():
            nonlocal index
            if index < len(chunks):
                result = chunks[index]
                index += 1
                return result
            return await receive()

        await self.app(scope, replay, send)
