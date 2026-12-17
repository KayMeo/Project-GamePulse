"""Collector người chơi với response mẫu thật (tests/fixtures), không gọi mạng."""

from __future__ import annotations

import csv
import json
from datetime import UTC
from pathlib import Path

import httpx

from gamepulse_pipeline.collectors import steam_players
from gamepulse_pipeline.collectors.base import HttpClient, RateLimiter
from gamepulse_pipeline.settings import SourceConfig
from gamepulse_pipeline.tracked_games import from_seed

FIX = Path(__file__).parent / "fixtures"


def fixture(name: str) -> tuple[int, dict]:
    d = json.loads((FIX / f"{name}.json").read_text(encoding="utf-8"))
    return d["_meta"]["status"], d["payload"]


def make_client() -> HttpClient:
    responses = {
        "730": fixture("steam_current_players_730"),
        "570": fixture("steam_current_players_570"),
        "999999999": fixture("steam_current_players_invalid_999999999"),
    }

    def handler(req: httpx.Request) -> httpx.Response:
        appid = req.url.params["appid"]
        if appid == "1":
            return httpx.Response(403, text="Forbidden")
        status, payload = responses[appid]
        return httpx.Response(status, json=payload)

    return HttpClient(SourceConfig(name="steam_web_api", base_url="https://api.test"),
                      transport=httpx.MockTransport(handler),
                      limiter=RateLimiter(), sleep=lambda s: None)


def test_collect_keeps_only_valid_and_never_writes_zero():
    with make_client() as c:
        res = steam_players.collect(c, [730, 570, 999999999, 1], api_key="K")
    keys = sorted(r.request_key for r in res.records)
    assert keys == ["570", "730"]
    assert len(res.errors) == 2
    assert any("999999999" in e and "404" in e for e in res.errors)
    for r in res.records:
        assert r.payload["response"]["player_count"] > 0
        assert r.params == {"appid": int(r.request_key)}      # key không được lưu
        assert "K" not in json.dumps(r.to_json())


def test_validate_rejects_result_not_1():
    from datetime import datetime

    from gamepulse_pipeline.collectors.base import FetchResult

    res = FetchResult(url="u", status=200, payload={"response": {"result": 42}},
                      fetched_at=datetime.now(UTC), attempts=1)
    assert steam_players.validate(res) == "result=42"
    res.payload = {"response": {"result": 1, "player_count": -1}}
    assert "player_count" in steam_players.validate(res)


def test_seed_loader(tmp_path: Path):
    p = tmp_path / "seed.csv"
    with p.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["steam_appid", "name", "tracking_group", "tracked_since"])
        w.writerow([730, "Counter-Strike 2", "top_reviews", "2026-12-17"])
    games = from_seed(p)
    assert games[0].steam_appid == 730 and games[0].tracking_group == "top_reviews"
    assert from_seed(tmp_path / "missing.csv") == []
