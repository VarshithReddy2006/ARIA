"""PR router — Pull Request Intelligence & Architecture Drift (PH2-003/004).

Endpoints:
  POST /api/pr/analyze
  GET  /api/pr/health
  POST /api/architecture/drift

Note on service resolution
--------------------------
Each endpoint resolves its service singletons through ``backend.api`` at call
time (``import backend.api as _api`` inside the function body).  This is the
standard Python mock pattern: ``@patch("backend.api.<name>")`` replaces the
attribute on the ``backend.api`` module object, so any code that looks up the
name on that module at call time will see the mock.  Binding the name at import
time (``from backend.dependencies import pr_intelligence_service``) would
capture the original object before the patch fires, making the mock invisible.
"""

import asyncio
import logging
import os
from typing import Optional

from fastapi import APIRouter, HTTPException

from backend.dependencies import ANALYSIS_STORE
from models import PRAnalyzeRequest, PRDriftRequest
from services.github_service import GitHubConfig

logger = logging.getLogger(__name__)

router = APIRouter(tags=["PR Intelligence"])


@router.post("/pr/analyze")
async def analyze_pull_request(request: PRAnalyzeRequest):
    """Analyze a GitHub Pull Request for risk, size, blast radius, symbol diffs, etc."""
    owner = request.owner
    repo = request.repo
    pr_number = request.pr_number

    if not owner or not repo or not pr_number:
        raise HTTPException(
            status_code=422,
            detail=(
                "Must provide either a valid pr_url or all of "
                "owner, repo, and pr_number."
            ),
        )

    repo_name = f"{owner}/{repo}"
    try:
        import backend.api as _api  # late import — test patches backend.api.<name>

        result = await asyncio.to_thread(
            _api.pr_intelligence_service.analyze_pull_request, owner, repo, pr_number
        )
        return result
    except ValueError as val_err:
        logger.warning("PR analysis lookup failed for %s: %s", repo_name, val_err)
        raise HTTPException(status_code=404, detail=str(val_err))
    except Exception as exc:
        logger.error(
            "PR analysis failed for %s (PR #%s): %s",
            repo_name,
            pr_number,
            exc,
            exc_info=True,
        )
        raise HTTPException(
            status_code=502,
            detail=f"GitHub API or analysis pipeline failed: {str(exc)}",
        )


@router.get("/pr/health")
async def get_pr_health(
    owner: Optional[str] = None,
    repo: Optional[str] = None,
):
    """Fast diagnostics endpoint for PR Intelligence."""
    import backend.api as _api  # late import — test patches backend.api.<name>

    from backend.byok_context import resolve_github_token

    token = resolve_github_token(GitHubConfig.load_token())
    github_token_exists = bool(token)

    rate_info: dict = {"limit": 0, "remaining": 0, "reset": 0}
    try:
        # Synchronous call so @patch("backend.api.github_service") intercepts it
        rate_info = await asyncio.to_thread(_api.github_service.get_rate_limit_info)
    except Exception:
        pass
    github_rate_limit_authenticated = (
        github_token_exists and rate_info.get("limit", 0) >= 5000
    )

    analysis_exists = False
    graph_avail = False
    symbol_avail = False

    if owner and repo:
        repo_name = f"{owner}/{repo}"
        logger.info("[DIAGNOSTICS] Requested repo_name: %s", repo_name)
        logger.info(
            "[DIAGNOSTICS] ANALYSIS_STORE keys: %s", list(ANALYSIS_STORE.keys())
        )

        g_dir = os.path.join("data", "graphs")
        s_dir = os.path.join("data", "symbols")
        if os.path.exists(g_dir):
            logger.info("[DIAGNOSTICS] Graphs files: %s", os.listdir(g_dir))
        if os.path.exists(s_dir):
            logger.info("[DIAGNOSTICS] Symbols files: %s", os.listdir(s_dir))

        analysis_exists = any(
            k.lower() == repo_name.lower() for k in ANALYSIS_STORE.keys()
        )
        try:
            # Synchronous calls so @patch("backend.api.<service>") intercepts them
            graph_avail = _api.graph_service.graph_exists(repo_name)
            symbol_avail = _api.symbol_service.index_exists(repo_name)
        except Exception:
            pass

    return {
        "github_token": github_token_exists,
        "github_auth": github_token_exists,
        "github_token_loaded": github_token_exists,
        # Credential material is never returned to clients; only presence is reported.
        "github_token_prefix": "configured" if token else "missing",
        "github_rate_limit_authenticated": github_rate_limit_authenticated,
        "rate_limit_remaining": rate_info.get("remaining", 0),
        "analysis_exists": analysis_exists,
        "graph_available": graph_avail,
        "symbol_index_available": symbol_avail,
        "status": "healthy",
    }


@router.post("/architecture/drift")
async def analyze_architecture_drift(request: PRDriftRequest):
    """Analyze a GitHub Pull Request for architectural drift, cycle changes, and coupling."""
    owner = request.owner
    repo = request.repo
    pr_number = request.pr_number

    if not owner or not repo or not pr_number:
        raise HTTPException(
            status_code=422,
            detail=(
                "Must provide either a valid pr_url or all of "
                "owner, repo, and pr_number."
            ),
        )

    repo_name = f"{owner}/{repo}"
    try:
        import backend.api as _api  # late import — test patches backend.api.<name>

        result = await asyncio.to_thread(
            _api.architecture_drift_service.analyze_drift, owner, repo, pr_number
        )
        return result
    except ValueError as val_err:
        logger.warning("Drift analysis lookup failed for %s: %s", repo_name, val_err)
        raise HTTPException(status_code=404, detail=str(val_err))
    except Exception as exc:
        logger.error(
            "Drift analysis failed for %s (PR #%s): %s",
            repo_name,
            pr_number,
            exc,
            exc_info=True,
        )
        raise HTTPException(
            status_code=502,
            detail=f"GitHub API or drift analysis pipeline failed: {str(exc)}",
        )


@router.get("/pr/open")
async def list_open_pulls(owner: str = "", repo: str = "", limit: int = 8):
    """Fetch open GitHub pull requests for the active repository."""
    if not owner or not repo or owner.lower() == "local":
        return {"pulls": [], "source": "local"}

    safe_limit = max(1, min(limit, 20))

    from backend.byok_context import resolve_github_token

    gh_token = resolve_github_token(os.environ.get("GITHUB_TOKEN", ""))

    def _fetch():
        import requests

        headers = {"Accept": "application/vnd.github.v3+json"}
        if gh_token:
            headers["Authorization"] = f"token {gh_token}"
        resp = requests.get(
            f"https://api.github.com/repos/{owner}/{repo}/pulls",
            params={"state": "open", "per_page": safe_limit},
            headers=headers,
            timeout=6,
        )
        if resp.status_code != 200:
            return {"pulls": [], "error": f"GitHub returned {resp.status_code}"}
        items = resp.json()
        if not isinstance(items, list):
            return {"pulls": []}
        return {
            "pulls": [
                {
                    "number": item.get("number"),
                    "title": item.get("title") or "",
                    "html_url": item.get("html_url") or "",
                    "user": (item.get("user") or {}).get("login") or "",
                    "head_ref": (item.get("head") or {}).get("ref") or "",
                    "base_ref": (item.get("base") or {}).get("ref") or "",
                }
                for item in items[:safe_limit]
            ]
        }

    try:
        return await asyncio.to_thread(_fetch)
    except Exception as exc:
        logger.warning("Failed to list open PRs for %s/%s: %s", owner, repo, exc)
        return {"pulls": [], "error": str(exc)}
