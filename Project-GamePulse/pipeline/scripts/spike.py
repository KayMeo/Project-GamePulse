"""Spike Phiên 1: gọi thử mọi endpoint với 5 game, lưu response mẫu vào tests/fixtures/.

Chạy:  .venv\\Scripts\\python.exe scripts\\spike.py
Không ghi DB. Không in secret (URL đã được redact).
"""

from __future__ import annotations

import json
import logging
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from gamepulse_pipeline.collectors import clients
from gamepulse_pipeline.collectors.base import FetchResult
from gamepulse_pipeline.settings import PIPELINE_DIR, get_settings

APPIDS = [730, 570, 1091500, 1245620, 413150]
FIX = PIPELINE_DIR / "tests" / "fixtures"
SUMMARY: list[dict[str, Any]] = []

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


def save(name: str, res: FetchResult, note: str = "", trim=None) -> None:
    payload = trim(res.payload) if trim and res.payload is not None else res.payload
    doc = {
        "_meta": {"url": res.url, "status": res.status, "attempts": res.attempts,
                  "fetched_at": res.fetched_at.isoformat(), "rate_headers": res.headers,
                  "error": res.error, "note": note},
        "payload": payload,
    }
    path = FIX / f"{name}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    SUMMARY.append({"name": name, "status": res.status, "error": res.error,
                    "bytes": path.stat().st_size, "headers": res.headers})
    print(f"  {name}: HTTP {res.status} {res.error or ''}")


def timed(fn):
    t = time.perf_counter()
    r = fn()
    return r, time.perf_counter() - t


def main() -> int:
    s = get_settings()
    s.require("STEAM_API_KEY", "ITAD_API_KEY")
    timings: dict[str, float] = {}

    print("== Steam Web API: GetNumberOfCurrentPlayers")
    with clients.steam_web_api() as c:
        t0 = time.perf_counter()
        for app in APPIDS:
            r = c.get("/ISteamUserStats/GetNumberOfCurrentPlayers/v1/",
                      params={"appid": app, "key": s.steam_api_key})
            save(f"steam_current_players_{app}", r)
        timings["current_players_5"] = time.perf_counter() - t0
        # appid không tồn tại / không có dữ liệu → xem Steam trả gì
        for app in (999999999, 1245621):
            r = c.get("/ISteamUserStats/GetNumberOfCurrentPlayers/v1/",
                      params={"appid": app, "key": s.steam_api_key})
            save(f"steam_current_players_invalid_{app}", r, note="appid không hợp lệ")
        # không có key
        r = c.get("/ISteamUserStats/GetNumberOfCurrentPlayers/v1/", params={"appid": 730})
        save("steam_current_players_nokey_730", r, note="gọi không kèm key")

    print("== Steam Store: appdetails")
    with clients.steam_store() as c:
        for app in APPIDS:
            r = c.get("/api/appdetails", params={"appids": app, "cc": "us", "l": "english"})
            save(f"steam_appdetails_{app}", r)
        r = c.get("/api/appdetails", params={"appids": "730,570", "cc": "us"})
        save("steam_appdetails_multi", r, note="nhiều appid không filter")
        r = c.get("/api/appdetails",
                  params={"appids": ",".join(map(str, APPIDS)), "cc": "us",
                          "filters": "price_overview"})
        save("steam_appdetails_multi_price", r, note="nhiều appid + filters=price_overview")
        r = c.get("/api/appdetails", params={"appids": 999999999, "cc": "us"})
        save("steam_appdetails_invalid", r, note="appid không tồn tại")
        r = c.get("/api/appdetails", params={"appids": 2778580, "cc": "us"})
        save("steam_appdetails_dlc_2778580", r, note="DLC Shadow of the Erdtree: kiểm tra type")

    print("== Steam: IUserReviewsService/GetAppReviews")
    with clients.steam_reviews() as c:
        for app in APPIDS:
            r = c.get("/IUserReviewsService/GetAppReviews/v1/",
                      params={"appid": app, "num_per_page": 0, "languages[0]": "all",
                              "filter": "all", "review_type": "all", "purchase_type": "all",
                              "key": s.steam_api_key})
            save(f"steam_reviews_{app}", r)
        r = c.get("/IUserReviewsService/GetAppReviews/v1/",
                  params={"appid": 730, "num_per_page": 0, "language": "all"})
        save("steam_reviews_nokey_englishonly_730", r, note="không key; language=all bị bỏ qua")
        r = c.get("/IUserReviewsService/GetAppReviews/v1/",
                  params={"appid": 730, "num_per_page": 0, "language": "all",
                          "purchase_type": "steam", "key": s.steam_api_key})
        save("steam_reviews_steam_purchase_englishonly_730", r, note="purchase_type=steam; language=all bị bỏ qua")
    with clients.steam_store() as c:
        r = c.get("/appreviews/730",
                  params={"json": 1, "num_per_page": 0, "language": "all",
                          "purchase_type": "all"})
        r.payload = None   # 302 về trang chủ (HTML ~1 MB): không lưu
        save("steam_appreviews_legacy_730", r, note="endpoint cũ /appreviews: 302 → trang chủ")

    print("== ITAD")
    with clients.itad(with_key=False) as c:
        r = c.post("/lookup/id/shop/61/v1", json=[f"app/{a}" for a in APPIDS])
        save("itad_lookup", r, note="không gửi key")
    ids = [v for v in (r.payload or {}).values() if v] if r.ok else []
    with clients.itad() as c:
        r = c.post("/games/prices/v3", params={"country": "US", "shops": 61}, json=ids)
        save("itad_prices", r)
        r_all = c.post("/games/prices/v3", params={"country": "US", "shops": 61,
                                                   "deals": "false"}, json=ids[:1])
        save("itad_prices_param_probe", r_all, note="thử thêm deals=false")
        since = (datetime.now(timezone.utc) - timedelta(days=730)).strftime("%Y-%m-%dT%H:%M:%SZ")
        lookup = json.loads((FIX / "itad_lookup.json").read_text(encoding="utf-8"))["payload"]
        for app in APPIDS:
            gid = (lookup or {}).get(f"app/{app}")
            if not gid:
                continue
            h = c.get("/games/history/v2", params={"id": gid, "country": "US", "shops": 61,
                                                   "since": since})
            save(f"itad_history_{app}", h, note=f"since={since}")
        gid = (lookup or {}).get("app/1091500")
        if gid:
            h = c.get("/games/history/v2", params={"id": gid, "country": "US", "shops": 61})
            save("itad_history_default_1091500", h, note="không truyền since")
        r_nokey = clients.itad(with_key=False)
        h = r_nokey.post("/games/prices/v3", params={"country": "US", "shops": 61}, json=ids[:1])
        save("itad_prices_nokey", h, note="prices không key")
        r_nokey.close()

    print("== SteamSpy")
    with clients.steamspy() as c:
        t0 = time.perf_counter()
        for app in APPIDS:
            r = c.get("", params={"request": "appdetails", "appid": app})
            save(f"steamspy_appdetails_{app}", r)
        timings["steamspy_5"] = time.perf_counter() - t0
        r, dt = timed(lambda: c.get("", params={"request": "all", "page": 0}))
        timings["steamspy_all_page0"] = dt
        n = len(r.payload) if isinstance(r.payload, dict) else None
        save("steamspy_all_page0", r, note=f"{n} app trên trang 0; fixture chỉ giữ 20 dòng",
             trim=lambda p: dict(list(p.items())[:20]) if isinstance(p, dict) else p)

    print("== IGDB: bỏ qua (chưa có key)")
    clients.igdb_available()

    (FIX / "_spike_summary.json").write_text(
        json.dumps({"timings_s": timings, "calls": SUMMARY}, ensure_ascii=False, indent=1),
        encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
