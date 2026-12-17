"""Centralised configuration system for ARIA using Pydantic Settings (core layer)."""

import os
from typing import Any, List, Optional
from dotenv import load_dotenv

# In development, local .env overrides system/IDE variables (preventing stale global keys from breaking local dev).
# In production, OS environment variables injected via Docker/Kubernetes/GitHub Actions must take precedence.
is_production = os.environ.get("APP_ENV", "development").lower() == "production"
load_dotenv(override=not is_production)

from pydantic import Field, field_validator  # noqa: E402
from pydantic_settings import BaseSettings, SettingsConfigDict  # noqa: E402


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        populate_by_name=True,
        extra="ignore",
        case_sensitive=False,
    )

    # App Settings
    app_env: str = Field("development", alias="APP_ENV")
    host: str = Field("0.0.0.0", alias="API_SERVER_HOST")
    port: int = Field(8001, alias="API_SERVER_PORT")
    log_level: str = Field("INFO", alias="LOG_LEVEL")
    log_format: str = Field("human", alias="LOG_FORMAT")  # "human" or "json"
    allowed_hosts: Any = Field(["*"], alias="ALLOWED_HOSTS")
    rate_limit_per_minute: int = Field(60, alias="RATE_LIMIT_PER_MINUTE")
    slow_request_threshold_seconds: float = Field(
        2.0, alias="SLOW_REQUEST_THRESHOLD_SECONDS"
    )
    api_key: Optional[str] = Field(None, alias="API_KEY")

    # Services Config
    github_token: Optional[str] = Field(None, alias="GITHUB_TOKEN")
    llm_provider: str = Field("gemini", alias="LLM_PROVIDER")
    llm_primary_provider: Optional[str] = Field(None, alias="LLM_PRIMARY_PROVIDER")
    llm_fallback_provider: str = Field("deepseek", alias="LLM_FALLBACK_PROVIDER")
    llm_failover_enabled: bool = Field(True, alias="LLM_FAILOVER_ENABLED")

    deepseek_api_key: Optional[str] = Field(None, alias="DEEPSEEK_API_KEY")
    deepseek_base_url: str = Field(
        "https://integrate.api.nvidia.com/v1", alias="DEEPSEEK_BASE_URL"
    )
    deepseek_model: str = Field(
        "deepseek-ai/deepseek-v4-flash-0731", alias="DEEPSEEK_MODEL"
    )
    deepseek_fallback_models: str = Field(
        "meta/llama-3.2-11b-vision-instruct,minimaxai/minimax-m3",
        alias="DEEPSEEK_FALLBACK_MODELS",
    )
    gemini_api_key: Optional[str] = Field(None, alias="GEMINI_API_KEY")
    gemini_model: str = Field("gemini-3.1-flash-lite", alias="GEMINI_MODEL")
    gemini_fallback_models: str = Field(
        "gemini-3.5-flash,gemini-3-flash-preview,gemini-flash-lite-latest,gemini-2.5-flash",
        alias="GEMINI_FALLBACK_MODELS",
    )
    gemini_thinking_budget: Optional[int] = Field(0, alias="GEMINI_THINKING_BUDGET")

    llm_connect_timeout: float = Field(10.0, alias="LLM_CONNECT_TIMEOUT")
    llm_read_timeout: float = Field(60.0, alias="LLM_READ_TIMEOUT")
    llm_total_timeout: float = Field(60.0, alias="LLM_TOTAL_TIMEOUT")
    llm_circuit_breaker_cooldown_seconds: float = Field(
        60.0, alias="LLM_CIRCUIT_BREAKER_COOLDOWN_SECONDS"
    )
    llm_circuit_breaker_failure_threshold: int = Field(
        3, alias="LLM_CIRCUIT_BREAKER_FAILURE_THRESHOLD"
    )

    embedding_model: str = Field("BAAI/bge-base-en-v1.5", alias="EMBEDDING_MODEL")
    embedding_backend: str = Field("onnx", alias="EMBEDDING_BACKEND")
    embedding_onnx_quantization: str = Field(
        "int8", alias="EMBEDDING_ONNX_QUANTIZATION"
    )
    embedding_onnx_threads: Optional[int] = Field(None, alias="EMBEDDING_ONNX_THREADS")
    embedding_batch_size: int = Field(64, alias="EMBEDDING_BATCH_SIZE")
    embedding_encode_batch_size: int = Field(16, alias="EMBEDDING_ENCODE_BATCH_SIZE")
    embedding_max_length: int = Field(384, alias="EMBEDDING_MAX_LENGTH")
    embedding_cache_size: int = Field(50000, alias="EMBEDDING_CACHE_SIZE")

    # DB & Cache Config
    sqlite_db_path: str = Field(
        default="/tmp/repo_understanding.db"
        if is_production
        else "data/repo_understanding.db",
        alias="SQLITE_DB_PATH",
    )
    analysis_store_path: str = Field(
        default="/app/data/analysis_store.json"
        if is_production
        else "data/analysis_store.json",
        alias="ANALYSIS_STORE_PATH",
    )
    chroma_db_path: str = Field("data/chroma_db", alias="CHROMA_DB_PATH")
    cache_file_path: str = Field("data/cache.json", alias="CACHE_FILE_PATH")
    cloned_repos_path: str = Field("data/cloned_repos", alias="CLONED_REPOS_PATH")

    # Vector Store & Qdrant Production Config (Phase 3)
    vector_store_backend: str = Field("qdrant", alias="VECTOR_STORE_BACKEND")
    vector_store_enable_fallback: bool = Field(
        True, alias="VECTOR_STORE_ENABLE_FALLBACK"
    )
    qdrant_url: Optional[str] = Field("http://127.0.0.1:6333", alias="QDRANT_URL")
    qdrant_api_key: Optional[str] = Field(None, alias="QDRANT_API_KEY")
    qdrant_grpc_port: Optional[int] = Field(6334, alias="QDRANT_GRPC_PORT")
    qdrant_prefer_grpc: bool = Field(True, alias="QDRANT_PREFER_GRPC")
    qdrant_timeout: float = Field(10.0, alias="QDRANT_TIMEOUT")
    qdrant_retry_attempts: int = Field(2, alias="QDRANT_RETRY_ATTEMPTS")

    # Frontend / CORS
    frontend_url: str = Field("http://localhost:4321", alias="FRONTEND_URL")

    # Queue & Build / Worker Concurrency
    worker_count: Optional[int] = Field(None, alias="WORKER_COUNT")
    aria_workers: Optional[int] = Field(None, alias="ARIA_WORKERS")
    web_concurrency: Optional[int] = Field(None, alias="WEB_CONCURRENCY")
    aria_max_concurrent_analyses: Optional[int] = Field(
        None, alias="ARIA_MAX_CONCURRENT_ANALYSES"
    )
    build_timeout: int = Field(1800, alias="BUILD_TIMEOUT")  # 30 minutes
    cache_size_limit: int = Field(1000, alias="CACHE_SIZE_LIMIT")

    @property
    def max_concurrent_analyses(self) -> int:
        """Maximum concurrent background repository analysis tasks."""
        if self.aria_max_concurrent_analyses and self.aria_max_concurrent_analyses > 0:
            return self.aria_max_concurrent_analyses
        cpu_cnt = os.cpu_count() or 2
        return min(4, max(2, cpu_cnt // 2))

    @property
    def effective_workers(self) -> int:
        """Resolve effective worker count based on environment and configuration."""
        if self.worker_count and self.worker_count > 0:
            return self.worker_count
        if self.aria_workers and self.aria_workers > 0:
            return self.aria_workers
        if self.web_concurrency and self.web_concurrency > 0:
            return self.web_concurrency
        if self.app_env in ("development", "test"):
            return 1
        # In production default safely to min(4, max(2, cpu_count // 2))
        cpu_cnt = os.cpu_count() or 2
        return min(4, max(2, cpu_cnt // 2))

    def __getattr__(self, item: str) -> Any:
        """Allow case-insensitive and alias-based attribute access (e.g. settings.GEMINI_API_KEY)."""
        if item.startswith("_"):
            raise AttributeError(
                f"'{type(self).__name__}' object has no attribute '{item}'"
            )

        lower_item = item.lower()
        if lower_item in self.__dict__:
            return self.__dict__[lower_item]

        for field_name, field_info in self.model_fields.items():
            if field_info.alias and field_info.alias.lower() == lower_item:
                return getattr(self, field_name)
            if field_name.lower() == lower_item:
                return getattr(self, field_name)

        raise AttributeError(
            f"'{type(self).__name__}' object has no attribute '{item}'"
        )

    def __getitem__(self, item: str) -> Any:
        """Allow dict-like access: settings['GEMINI_API_KEY'] or settings['gemini_api_key']."""
        try:
            return getattr(self, item)
        except AttributeError:
            raise KeyError(item)

    @field_validator(
        "embedding_onnx_threads",
        "worker_count",
        "aria_workers",
        "web_concurrency",
        "aria_max_concurrent_analyses",
        "qdrant_grpc_port",
        mode="before",
    )
    @classmethod
    def empty_str_to_none_int(cls, v: Any) -> Any:
        if v == "" or v is None:
            return None
        return v

    @field_validator(
        "api_key",
        "github_token",
        "deepseek_api_key",
        "deepseek_base_url",
        "deepseek_model",
        "gemini_api_key",
        "gemini_model",
        "llm_provider",
        "qdrant_api_key",
        mode="before",
    )
    @classmethod
    def strip_whitespace(cls, v: Optional[str]) -> Optional[str]:
        if isinstance(v, str):
            stripped = v.strip()
            return stripped if stripped else None
        return v

    @field_validator("deepseek_api_key")
    @classmethod
    def validate_api_key_if_deepseek(cls, v: Optional[str], info) -> Optional[str]:
        # Only validate when llm_provider is deepseek
        provider = info.data.get("llm_provider", "gemini")
        app_env = info.data.get("app_env", "development")
        if provider == "deepseek" and not v:
            if app_env == "production":
                raise ValueError(
                    "DEEPSEEK_API_KEY is required in production when LLM_PROVIDER is deepseek"
                )
        return v

    @field_validator("gemini_api_key")
    @classmethod
    def validate_api_key_if_gemini(cls, v: Optional[str], info) -> Optional[str]:
        # Only validate when llm_provider is gemini
        provider = info.data.get("llm_provider", "gemini")
        app_env = info.data.get("app_env", "development")
        if provider == "gemini" and not v:
            if app_env == "production":
                raise ValueError(
                    "GEMINI_API_KEY is required in production when LLM_PROVIDER is gemini"
                )
        return v

    @field_validator("allowed_hosts", mode="before")
    @classmethod
    def parse_allowed_hosts(cls, v: Any) -> List[str]:
        import json as _json

        if isinstance(v, str):
            v_str = v.strip()
            v_clean = v_str.replace('\\"', '"')
            if v_clean.startswith("[") and v_clean.endswith("]"):
                try:
                    res = _json.loads(v_clean)
                    if isinstance(res, list):
                        return [
                            str(item).strip().strip("'\"[] ")
                            for item in res
                            if str(item).strip().strip("'\"[] ")
                        ]
                except Exception:
                    pass
                v_clean = v_clean[1:-1].strip()

            # Split comma-separated string
            items = []
            for s in v_clean.split(","):
                cleaned = s.strip().strip("'\"[] ")
                if cleaned:
                    items.append(cleaned)
            return items if items else ["*"]

        if isinstance(v, list):
            return [
                str(item).strip().strip("'\"[] ")
                for item in v
                if str(item).strip().strip("'\"[] ")
            ]
        return ["*"]

    @field_validator("allowed_hosts")
    @classmethod
    def validate_allowed_hosts_in_production(cls, v: List[str], info) -> List[str]:
        app_env = info.data.get("app_env", "development")
        if app_env == "production":
            if not v or v == ["*"]:
                raise ValueError(
                    "ALLOWED_HOSTS must be explicitly configured in production "
                    '(e.g. ALLOWED_HOSTS=["api.yourdomain.com"]). '
                    "A wildcard (['*']) is not permitted."
                )
        return v

    @field_validator("sqlite_db_path", mode="before")
    @classmethod
    def resolve_sqlite_db_path(cls, v: Any, info) -> str:
        app_env = "development"
        if hasattr(info, "data") and isinstance(info.data, dict):
            app_env = info.data.get("app_env", "development")
        if isinstance(v, str) and v.strip():
            val = v.strip()
            # Explicitly configured absolute paths must be preserved exactly.
            # (e.g. /app/data/repo_understanding.db in Docker persistent volume)
            if os.path.isabs(val):
                db_dir = os.path.dirname(val)
                if db_dir:
                    try:
                        os.makedirs(db_dir, exist_ok=True)
                    except OSError:
                        pass
                return val

            # Default relative path in production falls back to /tmp/repo_understanding.db
            if (
                val == "data/repo_understanding.db"
                and str(app_env).lower() == "production"
            ):
                return "/tmp/repo_understanding.db"

            # Relative path: create parent directory if possible and return
            db_dir = os.path.dirname(os.path.abspath(val))
            if db_dir:
                try:
                    os.makedirs(db_dir, exist_ok=True)
                except OSError:
                    pass
            return val

        # Fallback when unset
        if str(app_env).lower() == "production":
            return "/tmp/repo_understanding.db"
        return "data/repo_understanding.db"


# Instantiate settings singleton
settings = Settings()


def get_settings(reload: bool = False) -> Settings:
    """Return an up-to-date Settings instance, reloading .env if requested."""
    global settings, is_production
    if reload:
        load_dotenv(override=not is_production)
        settings = Settings()
    return settings
