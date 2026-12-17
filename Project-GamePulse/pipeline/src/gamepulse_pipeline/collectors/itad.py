"""IsThereAnyDeal: lookup appid → uuid, giá hiện tại, lịch sử giá.

Không sửa số liệu giá (điều khoản ITAD) – chỉ lưu response gốc.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from datetime import datetime

from gamepulse_pipeline.collectors.base import HttpClient
from gamepulse_pipeline.flows.common import Batch
from gamepulse_pipeline.storage import RawRecord

SOURCE = "itad"
STEAM_SHOP_ID = 61
LOOKUP_BATCH = 500        # spike: 500 id / request OK
PRICES_BATCH = 200        # giới hạn tài liệu


def collect_lookup(client: HttpClient, appids: Sequence[int]) -> Batch:
    batch = Batch(SOURCE, "lookup")
    for i in range(0, len(appids), LOOKUP_BATCH):
        chunk = list(appids[i:i + LOOKUP_BATCH])
        batch.total += 1
        body = [f"app/{a}" for a in chunk]
        res = client.post(f"/lookup/id/shop/{STEAM_SHOP_ID}/v1", json=body)
        if not res.ok or not isinstance(res.payload, dict):
            batch.errors.append(f"lookup lô {chunk[0]}..: {res.error}")
            continue
        batch.records.append(RawRecord(f"batch={chunk[0]}-{chunk[-1]}", {"shop": STEAM_SHOP_ID,
                                       "ids": body}, res.status, res.fetched_at, res.payload))
    return batch


def collect_prices(client: HttpClient, itad_ids: Sequence[str], country: str = "US") -> Batch:
    batch = Batch(SOURCE, "prices")
    for i in range(0, len(itad_ids), PRICES_BATCH):
        chunk = list(itad_ids[i:i + PRICES_BATCH])
        batch.total += 1
        params = {"country": country, "shops": STEAM_SHOP_ID}
        res = client.post("/games/prices/v3", params=params, json=chunk)
        if not res.ok or not isinstance(res.payload, list):
            batch.errors.append(f"prices lô {i // PRICES_BATCH + 1}: {res.error}")
            continue
        batch.records.append(RawRecord(f"batch={i // PRICES_BATCH + 1}",
                                       {**params, "ids": chunk}, res.status, res.fetched_at,
                                       res.payload))
    return batch


def collect_history(client: HttpClient, items: Iterable[tuple[str, datetime]],
                    country: str = "US") -> Batch:
    """items: (itad_id, since). 1 game / request."""
    batch = Batch(SOURCE, "history")
    for itad_id, since in items:
        batch.total += 1
        params = {"id": itad_id, "country": country, "shops": STEAM_SHOP_ID,
                  "since": since.strftime("%Y-%m-%dT%H:%M:%SZ")}
        res = client.get("/games/history/v2", params=params)
        if not res.ok or not isinstance(res.payload, list):
            batch.errors.append(f"{itad_id}: {res.error}")
            continue
        batch.records.append(RawRecord(itad_id, params, res.status, res.fetched_at, res.payload))
    return batch
