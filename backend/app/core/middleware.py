"""Request middleware: request-id, CSRF header check, body-size limit, security headers.

All error responses are returned directly from the middleware dispatch method.
Do NOT raise exceptions from BaseHTTPMiddleware — Starlette wraps them in an
ExceptionGroup which prevents app-level handlers from catching them.
"""

from __future__ import annotations

import logging
import time
import uuid

from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response

from app.core.config import settings

logger = logging.getLogger(__name__)

# HTTP methods that must carry the CSRF header
_CSRF_ENFORCED_METHODS = {"POST", "PUT", "PATCH", "DELETE"}

# Security headers added to every response
_SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
}


def _body_too_large_response(request_id: str) -> JSONResponse:
    """Build a 413 JSON response with security headers already attached."""
    resp = JSONResponse(
        status_code=413,
        content={
            "error": {
                "code": "BODY_TOO_LARGE",
                "message": (f"Request body must not exceed {settings.MAX_BODY_SIZE_BYTES} bytes."),
                "details": {},
                "request_id": request_id,
            }
        },
    )
    resp.headers["X-Request-ID"] = request_id
    for h, v in _SECURITY_HEADERS.items():
        resp.headers[h] = v
    return resp


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Attach a request-id to every request and log the completed request.

    Request lifecycle:
      1. Generate / accept ``X-Request-ID``.
      2. Store it on ``request.state.request_id``.
      3. Fast-reject via Content-Length header when present.
      4. Stream body chunks and count bytes — catches chunked uploads without
         a Content-Length header; returns 413 as soon as the limit is exceeded.
      5. Check CSRF header on non-GET requests.
      6. Process the request.
      7. Attach security headers and ``X-Request-ID`` to the response.
      8. Emit a structured access log.
    """

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id

        # Fast path: reject before reading any bytes if Content-Length is already over limit
        content_length = request.headers.get("content-length")
        if content_length and int(content_length) > settings.MAX_BODY_SIZE_BYTES:
            return _body_too_large_response(request_id)

        # Slow path: count bytes while streaming so chunked uploads are also caught
        body_bytes = 0
        chunks: list[bytes] = []
        async for chunk in request.stream():
            body_bytes += len(chunk)
            if body_bytes > settings.MAX_BODY_SIZE_BYTES:
                return _body_too_large_response(request_id)
            chunks.append(chunk)

        # Reconstruct the body in Starlette's internal cache so route handlers can read it
        request._body = b"".join(chunks)  # noqa: SLF001

        # CSRF header check on state-changing methods — return 403 directly
        if request.method in _CSRF_ENFORCED_METHODS:
            if request.headers.get("X-Requested-With") != "fetch":
                resp = JSONResponse(
                    status_code=403,
                    content={
                        "error": {
                            "code": "CSRF_HEADER_MISSING",
                            "message": "Non-GET requests must include 'X-Requested-With: fetch'.",
                            "details": {},
                            "request_id": request_id,
                        }
                    },
                )
                self._add_headers(resp, request_id)
                return resp

        start = time.monotonic()
        response = await call_next(request)
        duration_ms = round((time.monotonic() - start) * 1000)

        self._add_headers(response, request_id)

        logger.info(
            "request completed",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "duration_ms": duration_ms,
                # user_id will be added here after auth is implemented (M1.1)
                "user_id": None,
            },
        )

        return response

    @staticmethod
    def _add_headers(response: Response, request_id: str) -> None:
        """Attach security headers and the request-id to the outgoing response."""
        response.headers["X-Request-ID"] = request_id
        for header, value in _SECURITY_HEADERS.items():
            response.headers[header] = value
