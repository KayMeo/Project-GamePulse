"""Review Steam theo D-040 (phương án e).

- ``GetItems`` (lô 100 game): tổng review, % tích cực, review_score – khớp trang store.
- ``GetAppReviews`` (1 game/request, ``languages[0]=all``): total_positive / total_negative chính xác.
  ``num_per_page=1`` để response ~1 KB (0 vẫn trả 20 review).
  ``purchase_type`` là enum SỐ: 0 = mua trên Steam (mặc định; chuỗi như "all" bị coi là 0),
  1 = tất cả, 2 = ngoài Steam. Trang store đếm 0, trừ game có ``counts_all_purchases`` (F2P,
  Dota 2, CS2...) đếm 1 → dùng đúng quy ước đó để khớp tổng của GetItems.
"""

from __future__ import annotations

import json
from collections.abc import Collection, Iterable, Sequence

from gamepulse_pipeline.collectors.base import FetchResult, HttpClient
from gamepulse_pipeline.flows.common import Batch
from gamepulse_pipeline.storage import RawRecord

ITEMS_SOURCE = "steam_web_api"
ITEMS_ENDPOINT = "store_items"
ITEMS_PATH = "/IStoreBrowseService/GetItems/v1/"
ITEMS_BATCH = 100

REVIEWS_SOURCE = "steam_reviews"
REVIEWS_ENDPOINT = "app_reviews"
REVIEWS_PATH = "/IUserReviewsService/GetAppReviews/v1/"
PURCHASE_STEAM = 0
PURCHASE_ALL = 1


def counts_all_purchases(items_payloads: Iterable[dict]) -> set[int]:
    """appid có reviews.counts_all_purchases = true trong response GetItems."""
    out: set[int] = set()
    for payload in items_payloads:
        for item in (payload or {}).get("response", {}).get("store_items", []):
            if (item.get("reviews") or {}).get("counts_all_purchases"):
                out.add(int(item["appid"]))
    return out


def items_params(appids: Sequence[int], country: str = "US") -> dict[str, str]:
    inp = {"ids": [{"appid": a} for a in appids],
           "context": {"language": "english", "country_code": country},
           "data_request": {"include_release": True, "include_reviews": True}}
    return {"input_json": json.dumps(inp, separators=(",", ":"))}


def collect_store_items(client: HttpClient, appids: Sequence[int], api_key: str | None,
                        country: str = "US") -> Batch:
    batch = Batch(ITEMS_SOURCE, ITEMS_ENDPOINT)
    for i in range(0, len(appids), ITEMS_BATCH):
        chunk = list(appids[i:i + ITEMS_BATCH])
        batch.total += 1
        params = items_params(chunk, country)
        res = client.get(ITEMS_PATH, params={**params, "key": api_key} if api_key else params)
        items = (res.payload or {}).get("response", {}).get("store_items") \
            if isinstance(res.payload, dict) else None
        if not res.ok or not isinstance(items, list):
            batch.errors.append(f"lô {chunk[0]}..{chunk[-1]}: {res.error or 'thiếu store_items'}")
            continue
        batch.records.append(RawRecord(f"batch={chunk[0]}-{chunk[-1]}", {"appids": chunk},
                                       res.status, res.fetched_at, res.payload))
    return batch


def validate_reviews(res: FetchResult) -> str | None:
    if not res.ok:
        return res.error or f"HTTP {res.status}"
    resp = res.payload.get("response") if isinstance(res.payload, dict) else None
    if not isinstance(resp, dict) or not isinstance(resp.get("query_summary"), dict):
        return "thiếu query_summary"
    return None


def collect_app_reviews(client: HttpClient, appids: Iterable[int], api_key: str | None,
                        all_purchases: Collection[int] = ()) -> Batch:
    batch = Batch(REVIEWS_SOURCE, REVIEWS_ENDPOINT)
    for appid in appids:
        batch.total += 1
        purchase = PURCHASE_ALL if appid in all_purchases else PURCHASE_STEAM
        params = {"appid": appid, "num_per_page": 1, "languages[0]": "all", "filter": "all",
                  "review_type": "all", "purchase_type": purchase}
        res = client.get(REVIEWS_PATH, params={**params, "key": api_key} if api_key else params)
        err = validate_reviews(res)
        if err:
            batch.errors.append(f"{appid}: {err}")
            continue
        batch.records.append(RawRecord(str(appid), params, res.status, res.fetched_at,
                                       res.payload))
    return batch
