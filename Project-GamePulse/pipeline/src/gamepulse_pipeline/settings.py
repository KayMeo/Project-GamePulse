"""Cấu hình pipeline: biến môi trường (.env) + config/sources.yaml.

Không in giá trị secret. Thiếu key → báo tên biến.
"""

from __future__ import annotations

import logging
import os
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml
from dotenv import load_dotenv

log = logging.getLogger(__name__)

PACKAGE_DIR = Path(__file__).resolve().parent
PIPELINE_DIR = PACKAGE_DIR.parents[1]          # pipeline/
REPO_DIR = PIPELINE_DIR.parent                 # Project-GamePulse/
SOURCES_YAML = PACKAGE_DIR / "config" / "sources.yaml"
SEED_TRACKED_GAMES = REPO_DIR / "dbt" / "seeds" / "tracked_games.csv"


@dataclass(frozen=True)
class SourceConfig:
    name: str
    base_url: str | None = None
    min_interval_seconds: float = 0.0
    window_seconds: float | None = None
    max_requests_per_window: int | None = None
    max_requests_per_second: float | None = None
    extra: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class Settings:
    database_url: str | None
    raw_storage: str
    local_raw_dir: Path
    s3_bucket: str | None
    aws_region: str
    steam_api_key: str | None
    itad_api_key: str | None
    twitch_client_id: str | None
    twitch_client_secret: str | None
    country_code: str
    currency: str
    error_threshold_pct: float
    sources: dict[str, SourceConfig]
    pg_dump_path: str | None = None   # PG_DUMP_PATH; trống → tìm pg_dump trong PATH

    def source(self, name: str) -> SourceConfig:
        return self.sources.get(name, SourceConfig(name=name))

    def require(self, *names: str) -> None:
        """Ném lỗi nêu TÊN biến còn thiếu (không bao giờ in giá trị)."""
        missing = [n for n in names if not getattr(self, n.lower(), None)]
        if missing:
            raise RuntimeError(f"Thiếu biến môi trường: {', '.join(n.upper() for n in missing)}")


def _env(name: str) -> str | None:
    value = os.getenv(name)
    return value.strip() if value and value.strip() else None


def _load_sources(path: Path) -> tuple[dict[str, Any], dict[str, SourceConfig]]:
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    known = {"base_url", "min_interval_seconds", "window_seconds",
             "max_requests_per_window", "max_requests_per_second"}
    sources: dict[str, SourceConfig] = {}
    for name, cfg in (data.get("sources") or {}).items():
        cfg = cfg or {}
        sources[name] = SourceConfig(
            name=name,
            base_url=cfg.get("base_url"),
            min_interval_seconds=float(cfg.get("min_interval_seconds") or 0.0),
            window_seconds=cfg.get("window_seconds"),
            max_requests_per_window=cfg.get("max_requests_per_window"),
            max_requests_per_second=cfg.get("max_requests_per_second"),
            extra={k: v for k, v in cfg.items() if k not in known},
        )
    return data, sources


def _normalize_db_url(url: str | None) -> str | None:
    # psycopg chấp nhận postgresql:// và postgres://; giữ nguyên.
    return url


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    load_dotenv(REPO_DIR / ".env", override=False)
    data, sources = _load_sources(SOURCES_YAML)
    region = data.get("region") or {}
    local_dir = Path(_env("LOCAL_RAW_DIR") or "./data/raw")
    if not local_dir.is_absolute():
        local_dir = (REPO_DIR / local_dir).resolve()
    return Settings(
        database_url=_normalize_db_url(_env("DATABASE_URL_PIPELINE")),
        raw_storage=(_env("RAW_STORAGE") or "local").lower(),
        local_raw_dir=local_dir,
        s3_bucket=_env("S3_BUCKET"),
        aws_region=_env("AWS_REGION") or "us-east-1",
        steam_api_key=_env("STEAM_API_KEY"),
        itad_api_key=_env("ITAD_API_KEY"),
        twitch_client_id=_env("TWITCH_CLIENT_ID"),
        twitch_client_secret=_env("TWITCH_CLIENT_SECRET"),
        country_code=region.get("country_code", "US"),
        currency=region.get("currency", "USD"),
        error_threshold_pct=float(data.get("error_threshold_pct", 10)),
        sources=sources,
        pg_dump_path=_env("PG_DUMP_PATH"),
    )
