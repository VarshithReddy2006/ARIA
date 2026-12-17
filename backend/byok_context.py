"""Per-request Bring-Your-Own-Key (BYOK) context using Python contextvars.

Allows local and Docker deployments to accept optional per-request API keys via
HTTP headers (`X-GitHub-Token`, `X-Gemini-Key`, `X-Nvidia-Key`,
`X-Nvidia-Base-Url`, `X-Llm-Provider`) without mutating process environment
variables or leaking credentials across concurrent requests.
"""

from __future__ import annotations

from contextvars import ContextVar
from dataclasses import dataclass
from typing import Optional

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request


@dataclass(frozen=True)
class ByokKeys:
    github_token: str = ""
    gemini_key: str = ""
    nvidia_key: str = ""
    nvidia_base_url: str = ""
    llm_provider: str = ""

    @property
    def has_any_llm_override(self) -> bool:
        return bool(
            self.gemini_key
            or self.nvidia_key
            or self.nvidia_base_url
            or self.llm_provider
        )


_BYOK_VAR: ContextVar[Optional[ByokKeys]] = ContextVar("aria_byok_keys", default=None)


def get_byok_keys() -> ByokKeys:
    """Return the active request's BYOK keys, or an empty ByokKeys instance."""
    return _BYOK_VAR.get() or ByokKeys()


def set_byok_keys(keys: ByokKeys):
    """Set BYOK keys for the current async context and return the reset token."""
    return _BYOK_VAR.set(keys)


def reset_byok_keys(token) -> None:
    """Reset the BYOK contextvar using the token returned by set_byok_keys."""
    _BYOK_VAR.reset(token)


def resolve_github_token(fallback: Optional[str] = None) -> str:
    byok = get_byok_keys()
    if byok.github_token:
        return byok.github_token
    return (fallback or "").strip()


def resolve_gemini_key(fallback: Optional[str] = None) -> str:
    byok = get_byok_keys()
    if byok.gemini_key:
        return byok.gemini_key
    return (fallback or "").strip()


def resolve_nvidia_key(fallback: Optional[str] = None) -> str:
    byok = get_byok_keys()
    if byok.nvidia_key:
        return byok.nvidia_key
    return (fallback or "").strip()


def resolve_nvidia_base_url(fallback: Optional[str] = None) -> str:
    byok = get_byok_keys()
    if byok.nvidia_base_url:
        return byok.nvidia_base_url
    return (fallback or "").strip()


def resolve_llm_provider(fallback: Optional[str] = None) -> str:
    byok = get_byok_keys()
    if byok.llm_provider in ("gemini", "deepseek"):
        return byok.llm_provider
    return (fallback or "gemini").strip().lower()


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
