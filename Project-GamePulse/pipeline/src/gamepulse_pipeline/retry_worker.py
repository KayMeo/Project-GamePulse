"""Worker nhận yêu cầu chạy lại từ Admin Dashboard (admin.retry_request).

Theo đúng services/admin/DB_CONTRACT.md:
- nhận việc bằng UPDATE ... FOR UPDATE SKIP LOCKED;
- chỉ cập nhật status, started_at, finished_at, new_run_id, message;
- chỉ chạy flow trong ALLOWED_FLOWS;
- khi khởi động: đánh dấu failed các yêu cầu 'running' bị bỏ dở (đúng khi chỉ có 1 worker).
`message` không chứa secret (chỉ tên lỗi + tóm tắt số liệu).

    python -m gamepulse_pipeline.retry_worker --once    # xử lý hết hàng đợi rồi thoát
Trong vận hành, scheduler gọi ``poll()`` mỗi 30 giây.
"""

from __future__ import annotations

import argparse
import json
import logging
from collections.abc import Callable
from typing import Any

import psycopg

from gamepulse_pipeline import db

log = logging.getLogger(__name__)

SQL_CLAIM = """
UPDATE admin.retry_request
SET status = 'running', started_at = now()
WHERE request_id = (
  SELECT request_id FROM admin.retry_request
  WHERE status = 'pending'
  ORDER BY request_id
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
RETURNING request_id, run_id, flow_name, source
"""

SQL_FINISH = """
UPDATE admin.retry_request
SET status = %(status)s, finished_at = now(), new_run_id = %(new_run_id)s, message = %(message)s
WHERE request_id = %(request_id)s AND status = 'running'
"""

SQL_RECOVER = """
UPDATE admin.retry_request
SET status = 'failed', finished_at = now(), message = 'Worker restarted'
WHERE status = 'running'
"""


def _players() -> dict[str, Any]:
    from gamepulse_pipeline.flows import ingest_players

    return ingest_players.run()


def _daily(step: str) -> Callable[[], dict[str, Any]]:
    def run() -> dict[str, Any]:
        from gamepulse_pipeline.flows import daily

        return daily.STEPS[step]()

    return run


def _dbt(args: list[str], flow: str) -> Callable[[], dict[str, Any]]:
    def run() -> dict[str, Any]:
        from gamepulse_pipeline.flows.dbt_runner import run_dbt

        return run_dbt(args, flow_name=flow)

    return run


# flow_name (như trong ops.pipeline_run) → hàm chạy lại. bootstrap_tracked_games KHÔNG cho phép
# (đổi danh sách game, chạy lâu) – chỉ chạy tay.
ALLOWED_FLOWS: dict[str, Callable[[], dict[str, Any]]] = {
    "ingest_players_hourly": _players,
    "ingest_store_daily": _daily("store"),
    "ingest_reviews_daily": _daily("reviews"),
    "ingest_itad_daily": _daily("itad"),
    "transform_daily": _dbt(["build"], "transform_daily"),
    "transform_hourly": _dbt(["build", "--select", "+tag:hourly"], "transform_hourly"),
}

OK_STATUSES = {"success", "success_with_errors"}
MAX_MESSAGE = 500


def recover(conn: psycopg.Connection) -> int:
    with conn.transaction(), conn.cursor() as cur:
        cur.execute(SQL_RECOVER)
        return cur.rowcount


def claim(conn: psycopg.Connection) -> tuple[int, Any, str, str | None] | None:
    with conn.transaction(), conn.cursor() as cur:
        cur.execute(SQL_CLAIM)
        return cur.fetchone()


def finish(conn: psycopg.Connection, request_id: int, status: str, new_run_id: str | None,
           message: str) -> None:
    with conn.transaction(), conn.cursor() as cur:
        cur.execute(SQL_FINISH, {"status": status, "new_run_id": new_run_id,
                                 "message": message[:MAX_MESSAGE], "request_id": request_id})


def execute(flow_name: str,
            flows: dict[str, Callable[[], dict[str, Any]]] = ALLOWED_FLOWS
            ) -> tuple[str, str | None, str]:
    """Chạy flow → (status done|failed, new_run_id, message)."""
    fn = flows.get(flow_name)
    if fn is None:
        return "failed", None, f"Flow '{flow_name}' is not allowed for retry"
    try:
        result = fn()
    except Exception as exc:  # noqa: BLE001 – mọi lỗi flow → failed; flow đã ghi ops.pipeline_run
        return "failed", None, f"{flow_name} raised {type(exc).__name__}"
    run_status = result.get("status")
    summary = {k: result[k] for k in ("status", "fetched", "loaded", "errors", "nodes", "failed")
               if k in result}
    status = "done" if run_status in OK_STATUSES else "failed"
    return status, result.get("run_id"), json.dumps(summary)


def process_one(conn: psycopg.Connection,
                flows: dict[str, Callable[[], dict[str, Any]]] = ALLOWED_FLOWS) -> bool:
    job = claim(conn)
    if not job:
        return False
    request_id, run_id, flow_name, _source = job
    log.info("Retry #%s: %s (run cũ %s)", request_id, flow_name, run_id)
    status, new_run_id, message = execute(flow_name, flows)
    finish(conn, request_id, status, new_run_id, message)
    log.info("Retry #%s → %s %s", request_id, status, message)
    return True


def poll(max_jobs: int = 10) -> int:
    """Xử lý tối đa max_jobs yêu cầu đang chờ. Trả số yêu cầu đã xử lý."""
    done = 0
    with db.connect() as conn:
        while done < max_jobs and process_one(conn):
            done += 1
    return done


def startup() -> int:
    with db.connect() as conn:
        n = recover(conn)
    if n:
        log.warning("Đánh dấu failed %d yêu cầu retry bị bỏ dở (worker khởi động lại)", n)
    return n


def main() -> None:
    logging.basicConfig(level=logging.INFO,
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    ap = argparse.ArgumentParser(description="Retry worker cho admin.retry_request")
    ap.add_argument("--once", action="store_true", help="xử lý hết hàng đợi rồi thoát")
    ap.parse_args()
    startup()
    print(json.dumps({"processed": poll(max_jobs=1000)}))


if __name__ == "__main__":
    main()
