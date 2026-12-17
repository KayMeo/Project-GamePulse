"""Khung chung cho flow: run_id + ops.pipeline_run + ghi raw + nạp raw.api_response."""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any
from uuid import UUID

import psycopg

from gamepulse_pipeline import db
from gamepulse_pipeline.ops.run_tracker import RunTracker
from gamepulse_pipeline.settings import SEED_TRACKED_GAMES, get_settings
from gamepulse_pipeline.storage import RawRecord, get_storage
from gamepulse_pipeline.storage.raw_loader import load_key
from gamepulse_pipeline.tracked_games import TrackedGame, load_tracked_games

log = logging.getLogger(__name__)

RECORDS_PER_FILE = 500


@dataclass
class Batch:
    """Kết quả 1 endpoint: bản ghi thành công + lỗi (mỗi lỗi = 1 đơn vị)."""

    source: str
    endpoint: str
    records: list[RawRecord] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    total: int = 0


@dataclass
class FlowContext:
    conn: psycopg.Connection
    run_id: UUID
    games: list[TrackedGame]
    games_source: str


def save_batch(conn: psycopg.Connection, run_id: UUID, batch: Batch) -> int:
    """Ghi bản gốc (chia file mỗi RECORDS_PER_FILE dòng) rồi nạp vào raw.api_response."""
    storage = get_storage()
    loaded = 0
    for i in range(0, len(batch.records), RECORDS_PER_FILE):
        key = storage.write_records(batch.source, batch.endpoint, run_id,
                                    batch.records[i:i + RECORDS_PER_FILE],
                                    part=i // RECORDS_PER_FILE + 1)
        loaded += load_key(conn, storage, key)
    return loaded


def run_flow(flow_name: str, source: str, body: Callable[[FlowContext], list[Batch]],
             limit: int | None = None) -> dict[str, Any]:
    """Chạy body(ctx) → danh sách Batch; lưu từng batch; ghi ops.pipeline_run."""
    settings = get_settings()
    t0 = time.perf_counter()
    with db.connect() as conn:
        tracker = RunTracker(conn, flow_name, source, settings.error_threshold_pct)
        run_id = tracker.start()
        stats = tracker.stats
        try:
            games, origin = load_tracked_games(conn, SEED_TRACKED_GAMES)
            if limit:
                games = games[:limit]
            if not games:
                raise RuntimeError("Không có game nào (admin.tracked_game và seed đều rỗng)")
            batches = body(FlowContext(conn, run_id, games, origin))
            for b in batches:
                stats.total += b.total
                stats.fetched += len(b.records)
                for e in b.errors:
                    stats.add_error(f"{b.endpoint} {e}")
                if b.records:
                    stats.loaded += save_batch(conn, run_id, b)
            status = tracker.finish()
        except Exception as exc:
            tracker.finish(fatal=f"{type(exc).__name__}: {exc}"[:500])
            raise
    summary = {"flow": flow_name, "run_id": str(run_id), "status": status,
               "games": len(games), "fetched": stats.fetched, "loaded": stats.loaded,
               "errors": len(stats.errors), "duration_s": round(time.perf_counter() - t0, 1)}
    log.info("%s: %s", flow_name, summary)
    return summary
