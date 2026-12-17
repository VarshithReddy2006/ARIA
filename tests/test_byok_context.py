"""Tests for per-request Bring-Your-Own-Key (BYOK) context and /api/v1/keys/status."""

from fastapi.testclient import TestClient

from backend.api import app
from backend.byok_context import get_byok_keys


def test_keys_status_reports_header_overrides_without_echoing_secrets():
    client = TestClient(app)
    resp = client.get(
        "/api/v1/keys/status",
        headers={
            "X-GitHub-Token": "ghp_test_secret_123",
            "X-Gemini-Key": "AIza_test_secret_456",
            "X-Nvidia-Key": "nvapi_test_secret_789",
            "X-Llm-Provider": "deepseek",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["github"] == "header"
    assert data["gemini"] == "header"
    assert data["nvidia"] == "header"
    assert data["llm_provider"] == "deepseek"
    # Never echo raw secret values
    raw_text = resp.text
    assert "ghp_test_secret_123" not in raw_text
    assert "AIza_test_secret_456" not in raw_text
    assert "nvapi_test_secret_789" not in raw_text


def test_byok_context_resets_after_request():
    client = TestClient(app)
    client.get(
        "/api/v1/keys/status",
        headers={"X-GitHub-Token": "ghp_isolated"},
    )
    # Outside request context, BYOK keys must be empty (no cross-request leakage)
    assert get_byok_keys().github_token == ""
