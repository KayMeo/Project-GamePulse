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


def test_results(target: Path) -> list[tuple[str, str, str, int | None]]:
    """(model, check_name, status pass|warn|fail, failed_rows) cho mọi test trong lần chạy."""
    rr, mf = target / "run_results.json", target / "manifest.json"
    if not rr.is_file() or not mf.is_file():
        return []
    nodes = json.loads(mf.read_text(encoding="utf-8")).get("nodes", {})
    out = []
    for r in json.loads(rr.read_text(encoding="utf-8")).get("results", []):
        uid = r.get("unique_id", "")
        if not uid.startswith("test."):
            continue
        node = nodes.get(uid, {})
        parents = [n for n in node.get("depends_on", {}).get("nodes", [])
                   if n.startswith(("model.", "seed.", "source."))]
        attached = node.get("attached_node") or (parents[0] if parents else "")
        model = attached.split(".")[-1] if attached else "unknown"
        status = {"pass": "pass", "warn": "warn"}.get(r.get("status"), "fail")
        out.append((model, node.get("name", uid.split(".")[2] if "." in uid else uid),
                    status, r.get("failures")))
    return out


def save_test_results(conn, run_id, rows) -> None:
    if not rows:
        return
    with conn.transaction(), conn.cursor() as cur:
        cur.executemany(
            """INSERT INTO ops.data_quality_result (run_id, model, check_name, status, failed_rows)
               VALUES (%s, %s, %s, %s, %s)""",
            [(run_id, m, c, st, f) for m, c, st, f in rows])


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
            target = DBT_DIR / "target"
            (target / "run_results.json").unlink(missing_ok=True)
            proc = subprocess.run(cmd, check=False, env=env, cwd=DBT_DIR, capture_output=True,
                                  text=True, encoding="utf-8", errors="replace",
                                  timeout=3 * 3600)
            total, failed, sample = _summarize(DBT_DIR / "target" / "run_results.json")
            if args and args[0] in ("build", "test"):
                save_test_results(conn, run_id, test_results(DBT_DIR / "target"))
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
