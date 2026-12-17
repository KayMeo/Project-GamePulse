"""Steam Store appdetails: 1 game / request (nhiều appid → HTTP 400, xem spike).

``success: false`` (game bị gỡ) vẫn là response hợp lệ → lưu để dbt đặt is_available = false.
"""

from __future__ import annotations

from collections.abc import Iterable

from gamepulse_pipeline.collectors.base import FetchResult, HttpClient
from gamepulse_pipeline.flows.common import Batch
from gamepulse_pipeline.storage import RawRecord

SOURCE = "steam_store"
ENDPOINT = "appdetails"
PATH = "/api/appdetails"


def validate(res: FetchResult, appid: int) -> str | None:
    if not res.ok:
        return res.error or f"HTTP {res.status}"
    entry = res.payload.get(str(appid)) if isinstance(res.payload, dict) else None
    if not isinstance(entry, dict) or "success" not in entry:
        return "thiếu khoá appid/success"
    return None


def collect(client: HttpClient, appids: Iterable[int], country: str = "us") -> Batch:
    batch = Batch(SOURCE, ENDPOINT)
    for appid in appids:
        batch.total += 1
        params = {"appids": appid, "cc": country.lower(), "l": "english"}
        res = client.get(PATH, params=params)
        err = validate(res, appid)
        if err:
            batch.errors.append(f"{appid}: {err}")
            continue
        batch.records.append(RawRecord(str(appid), params, res.status, res.fetched_at,
                                       res.payload))
    return batch
