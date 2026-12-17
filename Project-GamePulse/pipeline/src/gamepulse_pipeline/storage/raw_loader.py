"""Nạp file NDJSON gzip (local/S3) vào raw.api_response.

Idempotent: một s3_key đã nạp thì bỏ qua (raw chỉ thêm, không sửa).
Có thể replay: ``load_prefix`` nạp lại mọi file chưa có trong bảng.
"""

from __future__ import annotations

import logging
from uuid import UUID

import psycopg
from psycopg.types.json import Jsonb

from gamepulse_pipeline.storage import RawStorage

log = logging.getLogger(__name__)

INSERT_SQL = """
INSERT INTO raw.api_response
    (source, endpoint, request_key, params, http_status, payload, s3_key, fetched_at, run_id)
VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
"""


def parse_key(key: str) -> dict[str, str]:
    parts = {}
    for seg in key.split("/"):
        if "=" in seg:
            k, v = seg.split("=", 1)
            parts[k] = v
    missing = {"source", "endpoint", "run_id"} - parts.keys()
    if missing:
        raise ValueError(f"key thiếu {missing}: {key}")
    return parts


def _strip_nul(value):
    """Postgres jsonb không nhận ký tự \\u0000."""
    if isinstance(value, str):
        return value.replace("\x00", "")
    if isinstance(value, dict):
        return {k: _strip_nul(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_strip_nul(v) for v in value]
    return value


def load_key(conn: psycopg.Connection, storage: RawStorage, key: str) -> int:
    """Nạp 1 file. Trả số dòng đã thêm (0 nếu đã nạp trước đó)."""
    meta = parse_key(key)
    with conn.transaction():
        with conn.cursor() as cur:
            # khoá theo key để 2 tiến trình không nạp trùng
            cur.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (key,))
            records = storage.read_records(key)
            if not records:
                return 0
            # Dùng index ix_raw_lookup (source, endpoint, request_key, fetched_at):
            # file đã nạp ⇔ bản ghi đầu tiên của nó đã có với đúng s3_key.
            first = records[0]
            cur.execute(
                """SELECT 1 FROM raw.api_response
                   WHERE source = %s AND endpoint = %s AND request_key = %s
                     AND fetched_at = %s AND s3_key = %s LIMIT 1""",
                (meta["source"], meta["endpoint"], first.request_key, first.fetched_at, key),
            )
            if cur.fetchone():
                log.info("Bỏ qua, đã nạp: %s", key)
                return 0
            rows = [
                (meta["source"], meta["endpoint"], r.request_key,
                 Jsonb(_strip_nul(r.params)) if r.params is not None else None,
                 r.http_status,
                 Jsonb(_strip_nul(r.payload)) if r.payload is not None else None,
                 key, r.fetched_at, UUID(meta["run_id"]))
                for r in records
            ]
            cur.executemany(INSERT_SQL, rows)
    return len(rows)


def load_prefix(conn: psycopg.Connection, storage: RawStorage, prefix: str = "raw/") -> int:
    total = 0
    for key in storage.list(prefix):
        total += load_key(conn, storage, key)
    return total
