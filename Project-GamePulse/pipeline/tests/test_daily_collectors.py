"""Collector store / review / ITAD với response mẫu thật, không gọi mạng."""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx

from gamepulse_pipeline.collectors import itad, steam_reviews, steam_store
from gamepulse_pipeline.collectors.base import HttpClient, RateLimiter
from gamepulse_pipeline.flows.daily import history_plan
from gamepulse_pipeline.flows.dbt_runner import dbt_env
from gamepulse_pipeline.settings import SourceConfig

FIX = Path(__file__).parent / "fixtures"


def payload(name: str):
    return json.loads((FIX / f"{name}.json").read_text(encoding="utf-8"))["payload"]


def client(handler) -> HttpClient:
    return HttpClient(SourceConfig(name="t", base_url="https://api.test"),
                      transport=httpx.MockTransport(handler), limiter=RateLimiter(),
                      sleep=lambda s: None)


def test_store_keeps_success_false_and_skips_errors():
    def handler(req):
        appid = req.url.params["appids"]
        if appid == "730":
            return httpx.Response(200, json=payload("steam_appdetails_730"))
        if appid == "999999999":
            return httpx.Response(200, json=payload("steam_appdetails_invalid"))
        return httpx.Response(500)

    with client(handler) as c:
        b = steam_store.collect(c, [730, 999999999, 5])
    assert [r.request_key for r in b.records] == ["730", "999999999"]   # gỡ khỏi store vẫn lưu
    assert b.total == 3 and len(b.errors) == 1 and b.errors[0].startswith("5:")


def test_store_items_batches_of_100():
    calls = []

    def handler(req):
        inp = json.loads(req.url.params["input_json"])
        calls.append(len(inp["ids"]))
        assert inp["data_request"]["include_reviews"] is True
        return httpx.Response(200, json=payload("steam_store_items"))

    with client(handler) as c:
        b = steam_reviews.collect_store_items(c, list(range(1, 251)), "K")
    assert calls == [100, 100, 50] and len(b.records) == 3 and not b.errors
    assert "K" not in json.dumps([r.to_json() for r in b.records])


def test_app_reviews_uses_languages_array():
    seen = {}

    def handler(req):
        seen.update(req.url.params)
        if req.url.params["appid"] == "1":
            return httpx.Response(200, json={"response": {}})
        return httpx.Response(200, json=payload("steam_reviews_413150"))

    with client(handler) as c:
        b = steam_reviews.collect_app_reviews(c, [413150, 1], "K")
    assert seen["languages[0]"] == "all" and seen["num_per_page"] == "1"
    assert b.records[0].params["purchase_type"] == 0
    assert len(b.records) == 1 and b.errors == ["1: thiếu query_summary"]
    assert b.records[0].params.get("key") is None


def test_itad_lookup_and_prices_batching():
    sizes = {"lookup": [], "prices": []}

    def handler(req):
        body = json.loads(req.content)
        if "lookup" in req.url.path:
            sizes["lookup"].append(len(body))
            return httpx.Response(200, json={k: None for k in body})
        sizes["prices"].append(len(body))
        return httpx.Response(200, json=payload("itad_prices"))

    with client(handler) as c:
        itad.collect_lookup(c, list(range(1, 1201)))
        b = itad.collect_prices(c, [f"id{i}" for i in range(450)])
    assert sizes["lookup"] == [500, 500, 200]
    assert sizes["prices"] == [200, 200, 50] and len(b.records) == 3


def test_itad_history_since_param():
    def handler(req):
        assert req.url.params["since"].endswith("Z")
        return httpx.Response(200, json=payload("itad_history_1091500"))

    since = datetime(2024, 12, 17, tzinfo=UTC)
    with client(handler) as c:
        b = itad.collect_history(c, [("uuid-1", since)])
    assert b.records[0].request_key == "uuid-1"
    assert b.records[0].params["since"] == "2024-12-17T00:00:00Z"


def test_history_plan_backfill_then_incremental():
    now = datetime(2026, 12, 17, tzinfo=UTC)
    last = datetime(2026, 12, 16, 1, tzinfo=UTC)
    plan = dict(history_plan({1: "a", 2: "b", 3: "a"}, {"b": last}, now))
    assert plan["a"] == now - timedelta(days=730)            # chưa có → backfill 2 năm
    assert plan["b"] == last - timedelta(days=1)             # đã có → từ lần trước, chồng 1 ngày
    assert len(plan) == 2                                    # id trùng chỉ gọi 1 lần


def test_dbt_env_from_url():
    env = dbt_env("postgres://pipeline:p%40ss@db.example:6543/gamepulse")
    assert env == {"DBT_HOST": "db.example", "DBT_PORT": "6543", "DBT_USER": "pipeline",
                   "DBT_PASSWORD": "p@ss", "DBT_DBNAME": "gamepulse"}


def test_counts_all_purchases_from_store_items():
    # fixture thật: Dota 2 (570) và CS2 (730) có counts_all_purchases = true
    ids = steam_reviews.counts_all_purchases([payload("steam_store_items")])
    assert ids == {570, 730}

    seen = []

    def handler(req):
        seen.append((req.url.params["appid"], req.url.params["purchase_type"]))
        return httpx.Response(200, json=payload("steam_reviews_413150"))

    with client(handler) as c:
        steam_reviews.collect_app_reviews(c, [570, 413150], None, ids)
    assert seen == [("570", "1"), ("413150", "0")]
