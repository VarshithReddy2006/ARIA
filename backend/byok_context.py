"""FastAPI/Starlette middleware and re-exports for per-request BYOK context."""

from __future__ import annotations

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from core.byok_context import (
    ByokKeys,
    get_byok_keys,
    reset_byok_keys,
    resolve_gemini_key,
    resolve_github_token,
    resolve_llm_provider,
    resolve_nvidia_base_url,
    resolve_nvidia_key,
    set_byok_keys,
)

__all__ = [
    "ByokContextMiddleware",
    "ByokKeys",
    "get_byok_keys",
    "reset_byok_keys",
    "resolve_gemini_key",
    "resolve_github_token",
    "resolve_llm_provider",
    "resolve_nvidia_base_url",
    "resolve_nvidia_key",
    "set_byok_keys",
]


class ByokContextMiddleware(BaseHTTPMiddleware):
    """Populates per-request BYOK keys from X-* headers cleanly."""

    async def dispatch(self, request: Request, call_next):
        keys = ByokKeys(
            github_token=(request.headers.get("X-GitHub-Token") or "").strip(),
            gemini_key=(request.headers.get("X-Gemini-Key") or "").strip(),
            nvidia_key=(request.headers.get("X-Nvidia-Key") or "").strip(),
            nvidia_base_url=(request.headers.get("X-Nvidia-Base-Url") or "").strip(),
            llm_provider=(request.headers.get("X-Llm-Provider") or "").strip().lower(),
        )
        token = set_byok_keys(keys)
        try:
            return await call_next(request)
        finally:
            reset_byok_keys(token)
