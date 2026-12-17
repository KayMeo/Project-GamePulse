"""Xuất dump schema core + marts (dữ liệu + cấu trúc) cho thành viên App.

Đầu ra: <LOCAL_RAW_DIR cha>/dumps/dt=YYYY-MM-DD/core_marts.dump (pg_dump -Fc);
RAW_STORAGE=s3 → thêm bản trên S3 key dumps/dt=YYYY-MM-DD/core_marts.dump.
pg_dump: PG_DUMP_PATH trong .env (vd. D:\\PostGre\\bin\\pg_dump.exe), hoặc có trong PATH. Mật khẩu truyền qua PGPASSWORD (không qua tham số).

    python -m gamepulse_pipeline.flows.dump

Khôi phục (máy App, user postgres; DB đã dựng bằng infra/db/01..06 nên đã có các role).
Bảng do 02/03 tạo có khoá ngoại mà bảng dbt không có → KHÔNG dùng --clean; xoá 2 schema rồi restore:
    psql -U postgres -d gamepulse -c "DROP SCHEMA core CASCADE; DROP SCHEMA marts CASCADE;"
    pg_restore -U postgres -d gamepulse --exit-on-error core_marts.dump
Dump mang theo GRANT cho catalog_ro / analytics_ro / admin_svc (đã kiểm tra).
"""

from __future__ import annotations

import json
import logging
import os
import shutil
import subprocess
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

from gamepulse_pipeline import db
from gamepulse_pipeline.ops.run_tracker import RunTracker
from gamepulse_pipeline.settings import get_settings

log = logging.getLogger(__name__)

SCHEMAS = ("core", "marts")
FLOW_NAME = "dump_core_marts"


def find_pg_dump(configured: str | None) -> str:
    path = configured or shutil.which("pg_dump")
    if not path or not Path(path).exists():
        raise RuntimeError("Không tìm thấy pg_dump: đặt PG_DUMP_PATH trong .env")
    return path


def pg_env(database_url: str) -> tuple[list[str], dict[str, str]]:
    """Tham số kết nối (không chứa mật khẩu) + env có PGPASSWORD."""
    u = urlparse(database_url)
    args = ["-h", u.hostname or "localhost", "-p", str(u.port or 5432),
            "-U", unquote(u.username or "pipeline"), "-d", (u.path or "/gamepulse").lstrip("/")]
    env = {**os.environ, "PGPASSWORD": unquote(u.password or "")}
    if "sslmode=require" in (u.query or ""):
        env["PGSSLMODE"] = "require"
    return args, env


def dump_path(root: Path, day: str) -> Path:
    return root / "dumps" / f"dt={day}" / "core_marts.dump"


def run() -> dict[str, Any]:
    s = get_settings()
    s.require("DATABASE_URL")
    t0 = time.perf_counter()
    day = datetime.now(UTC).date().isoformat()
    root = s.local_raw_dir.parent if s.local_raw_dir.name == "raw" else s.local_raw_dir
    out = dump_path(root, day)
    out.parent.mkdir(parents=True, exist_ok=True)
    with db.connect() as conn:
        tracker = RunTracker(conn, FLOW_NAME, "dbt", s.error_threshold_pct)
        run_id = tracker.start()
        try:
            conn_args, env = pg_env(s.database_url or "")
            cmd = [find_pg_dump(s.pg_dump_path), "-Fc", "-f", str(out), *conn_args,
                   *[a for sch in SCHEMAS for a in ("-n", sch)]]
            proc = subprocess.run(cmd, env=env, capture_output=True, text=True, check=False,
                                  timeout=3600)
            if proc.returncode != 0:
                raise RuntimeError(f"pg_dump exit {proc.returncode}: {proc.stderr.strip()[-300:]}")
            key = None
            if s.raw_storage == "s3":
                from gamepulse_pipeline.storage import get_storage

                key = f"dumps/dt={day}/core_marts.dump"
                get_storage(s).put(key, out.read_bytes(), content_type="application/octet-stream")
            tracker.stats.total = tracker.stats.fetched = tracker.stats.loaded = 1
            status = tracker.finish()
        except Exception as exc:
            tracker.finish(fatal=f"{type(exc).__name__}: {exc}"[:500])
            raise
    summary = {"flow": FLOW_NAME, "run_id": str(run_id), "status": status, "file": str(out),
               "size_mb": round(out.stat().st_size / 1e6, 1), "s3_key": key,
               "duration_s": round(time.perf_counter() - t0, 1)}
    log.info("dump: %s", summary)
    return summary


def main() -> None:
    logging.basicConfig(level=logging.INFO,
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    print(json.dumps(run(), ensure_ascii=False))


if __name__ == "__main__":
    main()
