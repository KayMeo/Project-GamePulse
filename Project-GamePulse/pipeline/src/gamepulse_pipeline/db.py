"""Kết nối PostgreSQL bằng user pipeline (DATABASE_URL_PIPELINE)."""

from __future__ import annotations

import psycopg

from gamepulse_pipeline.settings import get_settings


def connect(autocommit: bool = True) -> psycopg.Connection:
    """Mặc định autocommit: mỗi ``conn.transaction()`` là 1 transaction thật (commit ngay),
    truy vấn lẻ không mở transaction ngầm kéo dài cả lần chạy (now() sẽ bị "đóng băng")."""
    settings = get_settings()
    settings.require("DATABASE_URL")
    if not settings.database_url:   # pragma: no cover - require() đã kiểm tra
        raise RuntimeError("Thiếu biến môi trường: DATABASE_URL_PIPELINE")
    return psycopg.connect(settings.database_url, autocommit=autocommit,
                           application_name="gamepulse-pipeline")
