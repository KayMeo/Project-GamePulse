"""Chạy dbt như 1 lần chạy trong ops.pipeline_run.

Kết nối lấy từ DATABASE_URL_PIPELINE → biến DBT_HOST/DBT_PORT/DBT_USER/DBT_PASSWORD/DBT_DBNAME
(profiles.yml đọc bằng env_var, không chứa mật khẩu).
"""

from __future__ import annotations

import json
import logging
import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

from gamepulse_pipeline import db
from gamepulse_pipeline.ops.run_tracker import RunTracker
from gamepulse_pipeline.settings import REPO_DIR, get_settings

log = logging.getLogger(__name__)

DBT_DIR = REPO_DIR / "dbt"


def dbt_env(database_url: str) -> dict[str, str]:
    u = urlparse(database_url)
    return {
        "DBT_HOST": u.hostname or "localhost",
        "DBT_PORT": str(u.port or 5432),
        "DBT_USER": unquote(u.username or "pipeline"),
        "DBT_PASSWORD": unquote(u.password or ""),
        "DBT_DBNAME": (u.path or "/gamepulse").lstrip("/") or "gamepulse",
    }


def _dbt_executable() -> str:
    exe = Path(sys.executable).with_name("dbt.exe" if os.name == "nt" else "dbt")
    return str(exe) if exe.exists() else "dbt"


def _summarize(run_results: Path) -> tuple[int, int, list[str]]:
    """(số node, số lỗi, mẫu lỗi). Test 'warn' không tính là lỗi."""
    if not run_results.is_file():
        return 0, 0, []
    data = json.loads(run_results.read_text(encoding="utf-8"))
    results = data.get("results", [])
    bad = [r for r in results if r.get("status") in ("error", "fail", "runtime error")]
    sample = [f"{r.get('unique_id')}: {(r.get('message') or '')[:150]}" for r in bad]
    return len(results), len(bad), sample


def run_dbt(args: list[str], flow_name: str = "transform") -> dict[str, Any]:
    s = get_settings()
    s.require("DATABASE_URL")
    env = {**os.environ, **dbt_env(s.database_url or "")}
    cmd = [_dbt_executable(), *args, "--project-dir", str(DBT_DIR), "--profiles-dir", str(DBT_DIR)]
    t0 = time.perf_counter()
    with db.connect() as conn:
        tracker = RunTracker(conn, flow_name, "dbt", s.error_threshold_pct)
        run_id = tracker.start()
        try:
            proc = subprocess.run(cmd, check=False, env=env, cwd=DBT_DIR, capture_output=True,
                                  text=True, encoding="utf-8", errors="replace",
                                  timeout=3 * 3600)
            total, failed, sample = _summarize(DBT_DIR / "target" / "run_results.json")
            tracker.stats.total = tracker.stats.fetched = tracker.stats.loaded = total
            for e in sample:
                tracker.stats.add_error(e)
            if proc.returncode != 0 and not sample:
                tail = (proc.stdout or proc.stderr or "")[-500:]
                tracker.stats.add_error(f"dbt exit {proc.returncode}: {tail}")
            # dbt lỗi bất kỳ → failed (không áp ngưỡng 10% cho biến đổi dữ liệu)
            status = tracker.finish("failed" if proc.returncode != 0 else "success")
        except Exception as exc:
            tracker.finish(fatal=f"{type(exc).__name__}: {exc}"[:500])
            raise
    summary = {"flow": flow_name, "run_id": str(run_id), "status": status, "nodes": total,
               "failed": failed, "duration_s": round(time.perf_counter() - t0, 1)}
    log.info("dbt %s: %s", " ".join(args), summary)
    return summary
