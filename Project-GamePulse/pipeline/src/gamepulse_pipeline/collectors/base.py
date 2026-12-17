"""HTTP client chung cho mọi collector.

- Rate limiter riêng mỗi nguồn (khoảng cách tối thiểu và/hoặc cửa sổ trượt).
- Retry tối đa 5 lần với backoff + jitter cho lỗi mạng / 429 / 5xx.
- Tôn trọng header ``Retry-After`` (giây hoặc HTTP-date).
- Không retry các 4xx khác.
Collector không gọi httpx trực tiếp; luôn đi qua ``HttpClient``.
"""

from __future__ import annotations

import email.utils
import logging
import random
import threading
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import httpx

from gamepulse_pipeline.settings import SourceConfig

log = logging.getLogger(__name__)

# httpx log INFO in nguyên URL (gồm cả ?key=...). Luôn chặn ở mức WARNING.
for _name in ("httpx", "httpcore"):
    logging.getLogger(_name).setLevel(logging.WARNING)

RETRYABLE_STATUS = {429, 500, 502, 503, 504}
DEFAULT_MAX_ATTEMPTS = 5
USER_AGENT = "GamePulse-pipeline/0.1 (+data collection for a student project)"


class RateLimiter:
    """Giới hạn theo khoảng cách tối thiểu giữa 2 request và/hoặc N request / cửa sổ."""

    def __init__(
        self,
        min_interval: float = 0.0,
        max_per_window: int | None = None,
        window_seconds: float | None = None,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self.min_interval = max(0.0, min_interval)
        self.max_per_window = max_per_window
        self.window_seconds = window_seconds
        self._clock = clock
        self._sleep = sleep
        self._last: float | None = None
        self._stamps: deque[float] = deque()
        self._blocked_until = 0.0
        self._lock = threading.Lock()

    @classmethod
    def from_config(cls, cfg: SourceConfig, **kw: Any) -> RateLimiter:
        min_interval = cfg.min_interval_seconds
        if cfg.max_requests_per_second:
            min_interval = max(min_interval, 1.0 / float(cfg.max_requests_per_second))
        return cls(
            min_interval=min_interval,
            max_per_window=cfg.max_requests_per_window,
            window_seconds=cfg.window_seconds,
            **kw,
        )

    def block_for(self, seconds: float) -> None:
        """Gọi khi server trả Retry-After: mọi request của nguồn này chờ."""
        with self._lock:
            self._blocked_until = max(self._blocked_until, self._clock() + seconds)

    def acquire(self) -> None:
        with self._lock:
            now = self._clock()
            wait = max(0.0, self._blocked_until - now)
            if self._last is not None:
                wait = max(wait, self._last + self.min_interval - now)
            if self.max_per_window and self.window_seconds:
                while self._stamps and self._stamps[0] <= now - self.window_seconds:
                    self._stamps.popleft()
                if len(self._stamps) >= self.max_per_window:
                    wait = max(wait, self._stamps[0] + self.window_seconds - now)
            if wait > 0:
                self._sleep(wait)
                now = self._clock()
            self._last = now
            if self.max_per_window and self.window_seconds:
                self._stamps.append(now)


def parse_retry_after(value: str | None, now: datetime | None = None) -> float | None:
    """Retry-After có thể là số giây hoặc HTTP-date. Trả số giây (>= 0) hoặc None."""
    if not value:
        return None
    value = value.strip()
    try:
        return max(0.0, float(value))
    except ValueError:
        pass
    try:
        dt = email.utils.parsedate_to_datetime(value)
    except (TypeError, ValueError):
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    now = now or datetime.now(timezone.utc)
    return max(0.0, (dt - now).total_seconds())


SECRET_PARAMS = ("key", "access_token", "client_secret")


def redact_url(url: httpx.URL | str) -> str:
    """Bỏ tham số chứa secret khỏi URL trước khi log/lưu."""
    url = httpx.URL(str(url))
    for name in SECRET_PARAMS:
        if name in url.params:
            url = url.copy_remove_param(name)
    return str(url)


@dataclass
class FetchResult:
    """Kết quả của 1 request sau khi đã retry xong."""

    url: str
    status: int                    # 0 = lỗi mạng, không có response
    payload: Any                   # JSON đã parse, hoặc text, hoặc None
    fetched_at: datetime
    attempts: int
    error: str | None = None
    headers: dict[str, str] | None = None

    @property
    def ok(self) -> bool:
        return 200 <= self.status < 300 and self.error is None


class HttpClient:
    def __init__(
        self,
        source: SourceConfig,
        *,
        headers: dict[str, str] | None = None,
        timeout: float = 30.0,
        max_attempts: int = DEFAULT_MAX_ATTEMPTS,
        backoff_base: float = 1.0,
        backoff_max: float = 60.0,
        max_retry_after: float = 600.0,
        transport: httpx.BaseTransport | None = None,
        limiter: RateLimiter | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self.source = source
        self.max_attempts = max_attempts
        self.backoff_base = backoff_base
        self.backoff_max = backoff_max
        self.max_retry_after = max_retry_after
        self._sleep = sleep
        self.limiter = limiter or RateLimiter.from_config(source, sleep=sleep)
        self._client = httpx.Client(
            base_url=source.base_url or "",
            headers={"User-Agent": USER_AGENT, **(headers or {})},
            timeout=timeout,
            transport=transport,
            follow_redirects=True,
        )

    def __enter__(self) -> HttpClient:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    def close(self) -> None:
        self._client.close()

    def _backoff(self, attempt: int) -> float:
        base = min(self.backoff_max, self.backoff_base * (2 ** (attempt - 1)))
        return base / 2 + random.uniform(0, base / 2)   # jitter

    def request(self, method: str, url: str, **kwargs: Any) -> FetchResult:
        attempt = 0
        last_error: str | None = None
        response: httpx.Response | None = None
        while attempt < self.max_attempts:
            attempt += 1
            self.limiter.acquire()
            fetched_at = datetime.now(timezone.utc)
            try:
                response = self._client.request(method, url, **kwargs)
            except httpx.TransportError as exc:   # lỗi mạng / timeout
                last_error = f"{type(exc).__name__}: {exc}"
                response = None
                log.warning("%s %s lỗi mạng (lần %d): %s",
                            self.source.name, method, attempt, type(exc).__name__)
                if attempt < self.max_attempts:
                    self._sleep(self._backoff(attempt))
                continue

            if response.status_code in RETRYABLE_STATUS and attempt < self.max_attempts:
                retry_after = parse_retry_after(response.headers.get("Retry-After"))
                if retry_after is not None:
                    wait = min(retry_after, self.max_retry_after)
                    self.limiter.block_for(wait)
                else:
                    wait = self._backoff(attempt)
                    self._sleep(wait)
                log.warning("%s HTTP %d (lần %d), chờ %.1fs",
                            self.source.name, response.status_code, attempt, wait)
                last_error = f"HTTP {response.status_code}"
                continue
            return self._to_result(response, fetched_at, attempt)

        if response is not None:
            return self._to_result(response, fetched_at, attempt)
        return FetchResult(url=redact_url(url), status=0, payload=None, fetched_at=fetched_at,
                           attempts=attempt, error=last_error or "unknown error")

    @staticmethod
    def _to_result(response: httpx.Response, fetched_at: datetime, attempt: int) -> FetchResult:
        payload: Any
        try:
            payload = response.json()
        except ValueError:
            payload = response.text or None
        error = None if response.is_success else f"HTTP {response.status_code}"
        if response.is_success and not isinstance(payload, (dict, list)) and payload is not None:
            error = "non-JSON response"
        keep = {k: v for k, v in response.headers.items()
                if k.lower().startswith(("x-ratelimit", "retry-after"))}
        return FetchResult(url=redact_url(response.request.url), status=response.status_code,
                           payload=payload, fetched_at=fetched_at, attempts=attempt,
                           error=error, headers=keep or None)

    def get(self, url: str, **kwargs: Any) -> FetchResult:
        return self.request("GET", url, **kwargs)

    def post(self, url: str, **kwargs: Any) -> FetchResult:
        return self.request("POST", url, **kwargs)
