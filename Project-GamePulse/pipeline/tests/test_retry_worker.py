"""Retry worker: logic chọn flow (không cần DB).

Vòng đời claim → finish đã kiểm tra thủ công với DB thật (xem docs/spike-results.md); không
để test tự tạo dòng trong admin.retry_request vì pipeline/admin_svc không có quyền xoá.
"""

from __future__ import annotations

from gamepulse_pipeline import retry_worker


def test_execute_disallowed_flow():
    status, run_id, msg = retry_worker.execute("bootstrap_tracked_games")
    assert status == "failed" and run_id is None and "not allowed" in msg


def test_execute_maps_run_status():
    flows = {
        "ok": lambda: {"run_id": "r1", "status": "success_with_errors", "fetched": 5},
        "bad": lambda: {"run_id": "r2", "status": "failed"},
        "boom": lambda: (_ for _ in ()).throw(RuntimeError("password=secret")),
    }
    assert retry_worker.execute("ok", flows)[:2] == ("done", "r1")
    assert retry_worker.execute("bad", flows)[:2] == ("failed", "r2")
    status, _, msg = retry_worker.execute("boom", flows)
    assert status == "failed" and "secret" not in msg      # không lộ nội dung lỗi


def test_allowed_flows_cover_scheduled_jobs():
    assert {"ingest_players_hourly", "ingest_store_daily", "ingest_reviews_daily",
            "ingest_itad_daily", "transform_daily", "transform_hourly"} <= set(
        retry_worker.ALLOWED_FLOWS)
