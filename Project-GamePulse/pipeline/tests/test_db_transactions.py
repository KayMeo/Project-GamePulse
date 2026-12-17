"""Kiểm tra với DB thật: finished_at > started_at (không có transaction ngầm kéo dài).

Bỏ qua nếu không kết nối được DATABASE_URL_PIPELINE (vd. trên CI).
"""

from __future__ import annotations

import time

import psycopg
import pytest

from gamepulse_pipeline.ops.run_tracker import RunTracker


@pytest.fixture
def conn():
    try:
        from gamepulse_pipeline import db

        c = db.connect()
    except (psycopg.OperationalError, RuntimeError):   # không có DB / thiếu biến
        pytest.skip("không có database")
    yield c
    c.close()


def test_run_tracker_times_advance(conn):
    t = RunTracker(conn, "test_run_tracker", "test")
    t.start()
    conn.execute("select 1")            # truy vấn lẻ giữa chừng (như load_tracked_games)
    time.sleep(1.1)
    t.finish("success")
    started, finished = conn.execute(
        "select started_at, finished_at from ops.pipeline_run where run_id = %s",
        (t.run_id,)).fetchone()
    with conn.transaction():
        conn.execute("delete from ops.pipeline_run where run_id = %s", (t.run_id,))
    assert (finished - started).total_seconds() >= 1
