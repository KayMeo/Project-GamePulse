"""Đọc lại raw.api_response để không gọi lặp (cache map ITAD, mốc since lịch sử)."""

from __future__ import annotations

from datetime import datetime

import psycopg

SQL_ITAD_MAP = """
SELECT DISTINCT ON (appid) appid, itad_id
FROM (
    SELECT substr(kv.key, 5)::int AS appid, kv.value #>> '{}' AS itad_id, r.fetched_at
    FROM raw.api_response r, jsonb_each(r.payload) kv
    WHERE r.source = 'itad' AND r.endpoint = 'lookup' AND r.http_status = 200
      AND kv.key LIKE 'app/%%'
) t
ORDER BY appid, fetched_at DESC
"""

SQL_HISTORY_LAST = """
SELECT request_key, max(fetched_at)
FROM raw.api_response
WHERE source = 'itad' AND endpoint = 'history' AND http_status = 200
GROUP BY request_key
"""


def itad_map(conn: psycopg.Connection) -> dict[int, str | None]:
    """appid → uuid ITAD theo lần lookup mới nhất (None = ITAD không có game này)."""
    with conn.cursor() as cur:
        cur.execute(SQL_ITAD_MAP)
        return {int(a): i for a, i in cur.fetchall()}


def itad_history_last_fetch(conn: psycopg.Connection) -> dict[str, datetime]:
    with conn.cursor() as cur:
        cur.execute(SQL_HISTORY_LAST)
        return dict(cur.fetchall())
