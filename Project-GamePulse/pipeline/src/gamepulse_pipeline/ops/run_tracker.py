"""Ghi ops.pipeline_run cho mỗi lần chạy."""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass, field
from uuid import UUID

import psycopg

log = logging.getLogger(__name__)

MAX_ERROR_SAMPLE = 2000


@dataclass
class RunStats:
    total: int = 0                 # số đơn vị (game) cần lấy
    fetched: int = 0
    loaded: int = 0
    errors: list[str] = field(default_factory=list)

    def add_error(self, msg: str) -> None:
        self.errors.append(msg)


def decide_status(total: int, error_count: int, threshold_pct: float) -> str:
    """> threshold% lỗi → failed; có lỗi → success_with_errors; không lỗi → success."""
    if error_count == 0:
        return "success"
    if total == 0 or error_count * 100.0 / total > threshold_pct:
        return "failed"
    return "success_with_errors"


class RunTracker:
    def __init__(self, conn: psycopg.Connection, flow_name: str, source: str | None,
                 threshold_pct: float = 10.0, run_id: UUID | None = None) -> None:
        self.conn = conn
        self.flow_name = flow_name
        self.source = source
        self.threshold_pct = threshold_pct
        self.run_id = run_id or uuid.uuid4()
        self.stats = RunStats()

    def start(self) -> UUID:
        with self.conn.transaction(), self.conn.cursor() as cur:
            cur.execute(
                """INSERT INTO ops.pipeline_run (run_id, flow_name, source, started_at, status)
                   VALUES (%s, %s, %s, now(), 'running')""",
                (self.run_id, self.flow_name, self.source),
            )
        return self.run_id

    def finish(self, status: str | None = None, fatal: str | None = None) -> str:
        s = self.stats
        if fatal:
            s.add_error(fatal)
            status = "failed"
        status = status or decide_status(s.total, len(s.errors), self.threshold_pct)
        sample = "\n".join(s.errors[:20])[:MAX_ERROR_SAMPLE] or None
        with self.conn.transaction(), self.conn.cursor() as cur:
            cur.execute(
                """UPDATE ops.pipeline_run
                   SET finished_at = now(), status = %s, records_fetched = %s,
                       records_loaded = %s, error_count = %s, error_sample = %s
                   WHERE run_id = %s""",
                (status, s.fetched, s.loaded, len(s.errors), sample, self.run_id),
            )
        log.info("Run %s %s: %s (fetched=%d loaded=%d errors=%d)", self.flow_name,
                 self.run_id, status, s.fetched, s.loaded, len(s.errors))
        return status
