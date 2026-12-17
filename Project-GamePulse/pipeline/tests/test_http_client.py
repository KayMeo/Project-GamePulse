"""Unit test HTTP client: không gọi mạng, dùng httpx.MockTransport."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from email.utils import format_datetime

import httpx
import pytest

from gamepulse_pipeline.collectors.base import HttpClient, RateLimiter, parse_retry_after
from gamepulse_pipeline.settings import SourceConfig


class FakeClock:
    def __init__(self) -> None:
        self.now = 0.0
        self.sleeps: list[float] = []

    def clock(self) -> float:
        return self.now

    def sleep(self, s: float) -> None:
        self.sleeps.append(s)
        self.now += s


def make_client(handler, clock: FakeClock | None = None, **kw) -> tuple[HttpClient, FakeClock]:
    clock = clock or FakeClock()
    src = SourceConfig(name="test", base_url="https://example.test")
    limiter = RateLimiter(min_interval=0, clock=clock.clock, sleep=clock.sleep)
    client = HttpClient(src, transport=httpx.MockTransport(handler), limiter=limiter,
                        sleep=clock.sleep, **kw)
    return client, clock


def sequence_handler(responses):
    calls = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        r = responses[min(calls["n"], len(responses) - 1)]
        calls["n"] += 1
        if isinstance(r, Exception):
            raise r
        return r

    return handler, calls


def test_success_parses_json():
    handler, calls = sequence_handler([httpx.Response(200, json={"a": 1})])
    client, _ = make_client(handler)
    res = client.get("/x", params={"q": 1})
    assert res.ok and res.payload == {"a": 1} and res.attempts == 1
    assert calls["n"] == 1
    assert "q=1" in res.url


def test_secret_key_redacted_from_url():
    handler, _ = sequence_handler([httpx.Response(200, json={})])
    client, _ = make_client(handler)
    res = client.get("/x", params={"key": "SECRET123", "appid": 730})
    assert "SECRET123" not in res.url and "appid=730" in res.url


def test_retries_5xx_then_succeeds():
    handler, calls = sequence_handler(
        [httpx.Response(503), httpx.Response(502), httpx.Response(200, json=[1])])
    client, clock = make_client(handler)
    res = client.get("/x")
    assert res.ok and res.attempts == 3 and calls["n"] == 3
    assert len(clock.sleeps) == 2 and all(s > 0 for s in clock.sleeps)


def test_backoff_grows_with_jitter_bounds():
    client, _ = make_client(lambda r: httpx.Response(200), backoff_base=1.0, backoff_max=60)
    for attempt in range(1, 6):
        base = min(60, 2 ** (attempt - 1))
        for _ in range(20):
            b = client._backoff(attempt)
            assert base / 2 <= b <= base


def test_does_not_retry_other_4xx():
    handler, calls = sequence_handler([httpx.Response(404, json={"err": "x"})])
    client, clock = make_client(handler)
    res = client.get("/x")
    assert not res.ok and res.status == 404 and calls["n"] == 1
    assert clock.sleeps == []


def test_gives_up_after_max_attempts():
    handler, calls = sequence_handler([httpx.Response(500)])
    client, _ = make_client(handler, max_attempts=5)
    res = client.get("/x")
    assert res.status == 500 and not res.ok and calls["n"] == 5 and res.attempts == 5


def test_network_error_retried_then_reported():
    err = httpx.ConnectError("boom")
    handler, calls = sequence_handler([err])
    client, _ = make_client(handler, max_attempts=3)
    res = client.get("/x")
    assert res.status == 0 and res.error and "ConnectError" in res.error
    assert calls["n"] == 3


def test_network_error_then_success():
    handler, calls = sequence_handler([httpx.ReadTimeout("slow"), httpx.Response(200, json={})])
    client, _ = make_client(handler)
    assert client.get("/x").ok and calls["n"] == 2


def test_respects_retry_after_seconds():
    handler, _ = sequence_handler(
        [httpx.Response(429, headers={"Retry-After": "7"}), httpx.Response(200, json={})])
    client, clock = make_client(handler)
    res = client.get("/x")
    assert res.ok
    assert clock.sleeps == [7.0]          # chờ đúng Retry-After, không thêm backoff


def test_retry_after_is_capped():
    handler, _ = sequence_handler(
        [httpx.Response(429, headers={"Retry-After": "99999"}), httpx.Response(200, json={})])
    client, clock = make_client(handler, max_retry_after=30)
    client.get("/x")
    assert clock.sleeps == [30]


def test_parse_retry_after_http_date():
    now = datetime(2026, 12, 17, 12, 0, tzinfo=timezone.utc)
    value = format_datetime(now + timedelta(seconds=42), usegmt=True)
    assert parse_retry_after(value, now=now) == pytest.approx(42)
    assert parse_retry_after("garbage") is None
    assert parse_retry_after(None) is None
    assert parse_retry_after("-3") == 0


def test_non_json_success_is_error():
    handler, _ = sequence_handler([httpx.Response(200, text="<html>oops</html>")])
    client, _ = make_client(handler)
    res = client.get("/x")
    assert res.status == 200 and not res.ok and res.error == "non-JSON response"


def test_rate_limiter_min_interval():
    clock = FakeClock()
    rl = RateLimiter(min_interval=1.5, clock=clock.clock, sleep=clock.sleep)
    rl.acquire()
    rl.acquire()
    rl.acquire()
    assert clock.sleeps == [1.5, 1.5]


def test_rate_limiter_window():
    clock = FakeClock()
    rl = RateLimiter(max_per_window=3, window_seconds=10, clock=clock.clock, sleep=clock.sleep)
    for _ in range(3):
        rl.acquire()
    assert clock.sleeps == []
    rl.acquire()                      # lần thứ 4 phải chờ hết cửa sổ
    assert clock.sleeps == [10]


def test_rate_limiter_from_config_per_second():
    cfg = SourceConfig(name="igdb", max_requests_per_second=4)
    assert RateLimiter.from_config(cfg).min_interval == pytest.approx(0.25)


def test_rate_limiter_block_for():
    clock = FakeClock()
    rl = RateLimiter(clock=clock.clock, sleep=clock.sleep)
    rl.block_for(5)
    rl.acquire()
    assert clock.sleeps == [5]
