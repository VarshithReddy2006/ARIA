<div align="center">

<img src="frontend/public/favicon.svg" width="72" alt="ARIA">

<h1>ARIA</h1>

<h3>AI-Powered Repository Intelligence</h3>

<p>
Understand unfamiliar codebases before you change them.
</p>

<p>
Overview · Reading Path · Grounded Chat · Issue Mapping · PR Review · Impact Analysis
</p>

![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)
![MCP](https://img.shields.io/badge/MCP-11_Tools-00B4D8?style=for-the-badge)
![Backend](https://img.shields.io/badge/FastAPI-Python-009688?style=for-the-badge)
![Frontend](https://img.shields.io/badge/Astro_5-React_18-818CF8?style=for-the-badge)

</div>

---

## Overview

**ARIA** is an AI-powered repository intelligence platform built on the **Repository Intelligence Architecture (RIA)**. Instead of treating source code as flat text chunks, ARIA parses repositories into **Abstract Syntax Trees (ASTs)**, builds **dependency, symbol, and knowledge graphs**, indexes code embeddings locally, and grounds every answer, issue map, PR review, and impact simulation in structural context.

### Input Sources & Backend Setup
- **GitHub URL** (`POST /api/v1/analyze`) — Public or private GitHub repositories (with optional `GITHUB_TOKEN` and branch targeting).
- **ZIP Upload** (`POST /api/v1/analyze/upload`) — Upload any `.zip` codebase archive directly for extraction and indexing.
- **Run Backend (BYOK & One-Click Docker)** — Paste your own `GITHUB_TOKEN`, `GEMINI_API_KEY`, and `DEEPSEEK_API_KEY` (NVIDIA NIM) directly in the landing page **Run Backend** modal (`localStorage` + per-request headers), or launch the local Docker backend in one click with **Run with Docker** (`POST /api/docker/start`) when Docker Desktop is running. Works seamlessly across both **Vercel** deployments and **local Docker** setups.

---

## 60-Second Self-Hosted Quick Start

Run the full stack (FastAPI backend + Astro SSR frontend) with Docker Compose:

```bash
git clone https://github.com/VarshithReddy2006/ARIA.git && cd ARIA
cp .env.example .env   # Set GEMINI_API_KEY (and optional GITHUB_TOKEN)
docker compose up -d --build
```

- **Dashboard**: `http://localhost:4321`
- **API**: `http://localhost:8001`
- **Health Check**: `http://localhost:8001/health`

Docker uses [Dockerfile.api](Dockerfile.api) for the Python backend and [Dockerfile.frontend](Dockerfile.frontend) (`ARIA_DEPLOY_TARGET=node`) for the standalone Astro server, with persistent volumes for `aria-data`, `aria-cloned-repos`, and `aria-model-cache`.

---

## Core Capabilities

Inside the analysis dashboard (`/analysis`), ARIA organizes repository intelligence into six focused views:

| Tab | Purpose |
|---|---|
| **Overview** | Repository summary, detected tech stack, architectural breakdown, and structural metrics. |
| **Reading Path** | Centrality-ranked onboarding order showing which files to read first to understand the system. |
| **Chat** | RIA-grounded conversational assistant with streaming responses, intent routing, and persistent chat history. |
| **Issues** | Maps open GitHub issues, bug reports, or stack traces to affected files and generates step-by-step fix plans. |
| **PR Review** | Unified pull-request risk, blast-radius scoring, and architecture drift analysis before merging. |
| **Impact** | Interactive impact-analysis graph (React Flow + Dagre) estimating affected files, modules, and tests for a proposed change. |

---

## Architecture & Pipeline

```text
GitHub URL / ZIP Archive
        │
        ▼
  Tree-sitter AST Parser (Python, JavaScript, TypeScript)
        │
        ├──► Symbol Index & Dependency / Knowledge Graphs (NetworkX)
        ├──► SHA-256 Incremental Change Detection
        └──► Local ONNX Embeddings (BAAI/bge-base-en-v1.5, int8) ──► ChromaDB / Qdrant
                                                                             │
                                                                             ▼
                                              Gemini 3.1 Flash Lite (with DeepSeek V4 Flash failover)
                                                                             │
                                                                             ▼
                                              Overview · Reading Path · Chat · Issues · PR Review · Impact
```

### Key Technical Components
- **AST & Graph Engine**: `tree-sitter` (`0.21.x`) for Python/JS/TS parsing and `networkx` for dependency topology, centrality-ordered reading paths, and impact propagation.
- **Local Embeddings**: `BAAI/bge-base-en-v1.5` (768d, configurable via `EMBEDDING_MODEL`) via `onnxruntime` (`int8` quantized by default, `pytorch` optional fallback) with `chromadb` (default) and `qdrant-client` support.
- **LLM Failover**: Primary `gemini-3.1-flash-lite` via `google-genai`, with automatic circuit-breaker failover to `deepseek-ai/deepseek-v4-flash-0731` (and NVIDIA NIM fallback models).
- **Frontend**: Astro 5 (`output: 'server'`) with `@astrojs/vercel` (default) and `@astrojs/node` (Docker) adapters, React 18, Tailwind CSS, React Flow + Dagre, a 5-chapter WebGL pixel-cinematic constellation landing page, and server-side API key proxying.

---

## Local Development

### 1. Environment Setup
```bash
cp .env.example .env
```
Minimum required in `.env`:
- `GEMINI_API_KEY` — Required for Chat, Issue Mapping, PR Review, and Impact Analysis.
- `API_KEY` — Shared API secret (default `local-dev-key` in development; required in `production`).
- `GITHUB_TOKEN` — Optional; raises GitHub API rate limits from 60 to 5,000 req/hr and enables private repositories.

### 2. Start the Backend (Port `8001`)
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn backend.api:app --host 0.0.0.0 --port 8001
```

### 3. Start the Frontend (Port `4321`)
Ensure `frontend/.env` sets `PUBLIC_API_URL=http://127.0.0.1:8001`, then run:
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:4321`.

---

## API & MCP Reference

### REST API (`/api/v1`)
- `POST /api/v1/analyze` — Queue asynchronous repository analysis from a GitHub `url` (returns `202` + `job_id`).
- `POST /api/v1/analyze/upload` — Upload and analyze a `.zip` archive (returns `202` + `job_id`).
- `GET /api/v1/analyze/{job_id}` — Poll analysis progress, stage status, and completion state.
- `POST /api/v1/chat` — RIA-grounded conversational Q&A over an indexed repository.
- `GET /health` & `GET /metrics` — Service health and Prometheus-compatible metrics.
- Additional routers under `backend/routers/`: `architecture`, `symbols`, `pr`, `twin`, `knowledge_graph`, `retrieval`, `reasoning`, `graph_rag`, `workspace`.

### Model Context Protocol (MCP)
[backend/mcp_server.py](backend/mcp_server.py) exposes **11 MCP tools** over stdio JSON-RPC for AI coding assistants:
- `list_repositories`
- `get_repository_summary`
- `get_file_symbols`
- `get_symbol_definition`
- `get_symbol_references`
- `get_call_graph`
- `get_dead_code`
- `query_codebase`
- `get_impact_analysis`
- `get_blast_radius`
- `get_api_surface`

---

## Testing

### Backend
```bash
pytest
```

### Frontend
```bash
cd frontend
npm run lint    # TypeScript type-check (tsc --noEmit)
npm run test    # Node test runner (232 tests across 37 suites)
npm run build   # Astro production build
```

### CI/CD
- **[.github/workflows/ci.yml](.github/workflows/ci.yml)** — Runs on pushes and PRs to `main`:
  - `backend-lint-and-test`: Ruff lint/format checks and `pytest` coverage gate (`agents`, `backend`, `core`, `memory`, `models`, `services`, `storage`, `utils`).
  - `frontend-build`: TypeScript check (`npm run lint`), Node test runner (`npm test`), Vercel build, and standalone Node Docker build (`ARIA_DEPLOY_TARGET=node`).
  - `container-build`: Builds `Dockerfile.api` and `Dockerfile.frontend` via Docker Buildx and validates `docker-compose.yml`.
- **[.github/workflows/release.yml](.github/workflows/release.yml)** — Runs on `v*` tags to build/push `aria-api` and `aria-frontend` images to GHCR and publish a GitHub Release.

---

## Project Structure

```text
Repo-Intelligence-Agent/
├── backend/                # FastAPI entrypoint (api.py), routers/, mcp_server.py
├── services/               # AST parsing, ONNX embeddings, RIA, chat, PR, impact, reading path
├── core/                   # Config (Pydantic Settings), target resolution, shared core
├── agents/                 # Agent orchestration modules
├── infrastructure/         # Job execution and runtime infrastructure
├── memory/                 # Session & conversation memory
├── models/                 # Domain & API schemas
├── storage/                # SQLite & vector persistence
├── utils/                  # Shared helpers
├── frontend/               # Astro 5 + React 18 + Tailwind + React Flow UI & tests
├── tests/                  # Python unit, integration, architecture, and load tests
├── docker-compose.yml      # Self-hosted API + Frontend stack
├── Dockerfile.api          # Backend container image
├── Dockerfile.frontend     # Standalone Astro Node container image
├── requirements.txt        # Python dependencies
└── .env.example            # Environment configuration template
```

---

## License

MIT License — see [LICENSE](LICENSE).
