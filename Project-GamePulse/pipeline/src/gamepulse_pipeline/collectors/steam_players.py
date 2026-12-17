"""Collector số người chơi hiện tại: ISteamUserStats/GetNumberOfCurrentPlayers/v1.

Chỉ lưu response thành công (HTTP 200, result == 1, có player_count).
Lỗi → bỏ qua game đó, KHÔNG ghi gì (không ghi 0).
"""

from __future__ import annotations

import logging
from collections.abc import Iterable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

from gamepulse_pipeline.collectors.base import FetchResult, HttpClient
from gamepulse_pipeline.storage import RawRecord

log = logging.getLogger(__name__)

SOURCE = "steam_web_api"
ENDPOINT = "current_players"
PATH = "/ISteamUserStats/GetNumberOfCurrentPlayers/v1/"


@dataclass
class PlayersResult:
    records: list[RawRecord] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


def validate(res: FetchResult) -> str | None:
    """None nếu hợp lệ, ngược lại là mô tả lỗi."""
    if not res.ok:
        return res.error or f"HTTP {res.status}"
    resp = res.payload.get("response") if isinstance(res.payload, dict) else None
    if not isinstance(resp, dict):
        return "thiếu 'response'"
    if resp.get("result") != 1:
        return f"result={resp.get('result')}"
    count = resp.get("player_count")
    if not isinstance(count, int) or count < 0:
        return f"player_count không hợp lệ: {count!r}"
    return None


def fetch_one(client: HttpClient, appid: int, api_key: str | None) -> tuple[RawRecord | None, str | None]:
    params = {"appid": appid}
    query = {**params, "key": api_key} if api_key else params
    res = client.get(PATH, params=query)
    err = validate(res)
    if err:
        return None, f"{appid}: {err}"
    return RawRecord(request_key=str(appid), params=params, http_status=res.status,
                     fetched_at=res.fetched_at, payload=res.payload), None


def collect(client: HttpClient, appids: Iterable[int], api_key: str | None,
            workers: int = 4) -> PlayersResult:
    """Gọi song song (rate limiter của client vẫn giới hạn tốc độ chung)."""
    out = PlayersResult()
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for rec, err in pool.map(lambda a: fetch_one(client, a, api_key), appids):
            if rec is not None:
                out.records.append(rec)
            if err:
                out.errors.append(err)
    return out
