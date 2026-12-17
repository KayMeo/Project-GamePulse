"""Chọn ~1.000 game để theo dõi (D-019) → dbt/seeds/tracked_games.csv.

Nguồn (Steam Web API chính thức, có key):
1. ``IStoreService/GetAppList`` – mọi app loại game (phân trang theo last_appid).
2. ``IStoreBrowseService/GetItems`` – theo lô 100 app: ``type`` (0 = game), ngày phát hành,
   tổng review (``reviews.summary_filtered.review_count``, khớp trang store và SteamSpy).

Quy tắc:
- Chỉ ``type == 0`` (game), ``success == 1``, ``visible``, đã phát hành (ngày ≤ hôm nay);
  bỏ ``EXCLUDE_APPIDS`` (công cụ Steam xếp nhầm là game, vd. SteamVR).
- ``top_reviews``: TOP_N game có tổng review cao nhất.
- ``new_release``: NEW_N game phát hành trong 12 tháng gần nhất, tổng review ≥ NEW_MIN_REVIEWS,
  chưa nằm trong nhóm top; xếp theo tổng review.
Response gốc ghi vào raw (local/S3) + raw.api_response. Chạy tay 1 lần:
    python -m gamepulse_pipeline.flows.bootstrap_tracked_games
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable

from gamepulse_pipeline import db
from gamepulse_pipeline.collectors import clients
from gamepulse_pipeline.ops.run_tracker import RunTracker
from gamepulse_pipeline.settings import SEED_TRACKED_GAMES, get_settings
from gamepulse_pipeline.storage import RawRecord, get_storage
from gamepulse_pipeline.storage.raw_loader import load_key

log = logging.getLogger(__name__)

TOP_N = 800
NEW_N = 200
NEW_MIN_REVIEWS = 500
BATCH = 100
APPLIST_PAGE = 50000
WORKERS = 1   # 8 luồng → HTTP 429; tuần tự (~2-3 s/lô) không bị chặn

SQL_CACHED_ITEMS = """
SELECT params->'appids', payload->'response'->'store_items'
FROM raw.api_response
WHERE source = 'steam_web_api' AND endpoint = 'store_items' AND http_status = 200
  AND fetched_at >= %s
"""


def cached_store_items(conn, day: date) -> Iterable[tuple[list[int], list[dict[str, Any]]]]:
    start = datetime(day.year, day.month, day.day, tzinfo=timezone.utc)
    with conn.cursor() as cur:
        cur.execute(SQL_CACHED_ITEMS, (start,))
        for appid_list, items in cur:
            yield [int(a) for a in (appid_list or [])], (items or [])
STEAM_TYPE_GAME = 0
# App Steam xếp type = 0 (game) nhưng thực chất là công cụ – loại thủ công, ghi lý do.
EXCLUDE_APPIDS: dict[int, str] = {
    250820: "SteamVR – runtime VR, không phải game",
}


@dataclass(frozen=True)
class Candidate:
    appid: int
    name: str
    review_count: int
    release_date: date | None


def parse_store_item(item: dict[str, Any], today: date) -> Candidate | None:
    """Trả Candidate nếu item là game đã phát hành và còn trên store; ngược lại None."""
    if item.get("success") != 1 or item.get("type") != STEAM_TYPE_GAME:
        return None
    if int(item.get("appid") or 0) in EXCLUDE_APPIDS:
        return None
    if not item.get("visible", False):
        return None
    release = item.get("release") or {}
    if release.get("is_coming_soon"):
        return None
    ts = release.get("steam_release_date")
    rdate = datetime.fromtimestamp(ts, tz=timezone.utc).date() if ts else None
    if rdate and rdate > today:
        return None
    summary = (item.get("reviews") or {}).get("summary_filtered") or {}
    count = int(summary.get("review_count") or 0)
    if count <= 0:
        return None
    return Candidate(appid=int(item["appid"]), name=(item.get("name") or "").strip(),
                     review_count=count, release_date=rdate)


def select_games(candidates: Iterable[Candidate], today: date, top_n: int = TOP_N,
                 new_n: int = NEW_N, new_min_reviews: int = NEW_MIN_REVIEWS
                 ) -> list[tuple[Candidate, str]]:
    ranked = sorted({c.appid: c for c in candidates}.values(),
                    key=lambda c: (-c.review_count, c.appid))
    top = ranked[:top_n]
    top_ids = {c.appid for c in top}
    since = today - timedelta(days=365)
    new = [c for c in ranked
           if c.appid not in top_ids and c.release_date and since <= c.release_date <= today
           and c.review_count >= new_min_reviews][:new_n]
    return [(c, "top_reviews") for c in top] + [(c, "new_release") for c in new]


def write_seed(rows: list[tuple[Candidate, str]], path: Path, tracked_since: date) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["steam_appid", "name", "tracking_group", "tracked_since"])
        for c, group in rows:
            w.writerow([c.appid, c.name, group, tracked_since.isoformat()])


def run(output: Path = SEED_TRACKED_GAMES, top_n: int = TOP_N, new_n: int = NEW_N,
        new_min_reviews: int = NEW_MIN_REVIEWS, reuse_raw: bool = True) -> dict[str, Any]:
    settings = get_settings()
    settings.require("STEAM_API_KEY")
    storage = get_storage(settings)
    today = datetime.now(timezone.utc).date()

    with db.connect() as conn:
        tracker = RunTracker(conn, "bootstrap_tracked_games", "steam",
                             settings.error_threshold_pct)
        run_id = tracker.start()
        stats = tracker.stats
        try:
            with clients.steam_web_api(settings) as c:
                # 1. Danh sách app loại game
                appids: list[int] = []
                applist_records: list[RawRecord] = []
                last = 0
                while True:
                    params = {"include_games": "true", "include_dlc": "false",
                              "include_software": "false", "include_videos": "false",
                              "include_hardware": "false", "max_results": APPLIST_PAGE,
                              "last_appid": last}
                    r = c.get("/IStoreService/GetAppList/v1/",
                              params={**params, "key": settings.steam_api_key})
                    if not r.ok:
                        raise RuntimeError(f"GetAppList lỗi: {r.error}")
                    applist_records.append(RawRecord(f"last_appid={last}", params, r.status,
                                                     r.fetched_at, r.payload))
                    resp = r.payload.get("response", {})
                    appids += [a["appid"] for a in resp.get("apps", [])]
                    if not resp.get("have_more_results"):
                        break
                    last = resp["last_appid"]
                key = storage.write_records("steam_web_api", "app_list", run_id, applist_records)
                stats.loaded += load_key(conn, storage, key)
                log.info("GetAppList: %d app loại game", len(appids))

                # 2. GetItems theo lô
                candidates: list[Candidate] = []
                records: list[RawRecord] = []
                part = 1
                # Dùng lại response GetItems đã có trong raw (cùng ngày UTC) → chạy lại không gọi lặp
                covered: set[int] = set()
                if reuse_raw:
                    for appid_list, items in cached_store_items(conn, today):
                        covered.update(appid_list)
                        for item in items:
                            cand = parse_store_item(item, today)
                            if cand:
                                candidates.append(cand)
                    log.info("Dùng lại raw hôm nay: %d app đã có, %d ứng viên",
                             len(covered), len(candidates))
                missing = [a for a in appids if a not in covered]
                batches = [missing[i:i + BATCH] for i in range(0, len(missing), BATCH)]
                stats.total = len(batches)

                def fetch(batch: list[int]):
                    inp = {"ids": [{"appid": a} for a in batch],
                           "context": {"language": "english", "country_code": "US"},
                           "data_request": {"include_release": True,
                                            "include_reviews": True}}
                    params = {"input_json": json.dumps(inp, separators=(",", ":"))}
                    return c.get("/IStoreBrowseService/GetItems/v1/",
                                 params={**params, "key": settings.steam_api_key})

                # Spike: 8 luồng song song → Steam trả 429 liên tục; mặc định chạy tuần tự.
                pool = ThreadPoolExecutor(max_workers=WORKERS)
                results = pool.map(fetch, batches)
                for n, (batch, r) in enumerate(zip(batches, results, strict=True), 1):
                    if not r.ok:
                        stats.add_error(f"GetItems lô {n} ({batch[0]}..): {r.error}")
                        continue
                    stats.fetched += 1
                    records.append(RawRecord(f"batch={batch[0]}-{batch[-1]}",
                                             {"appids": batch}, r.status, r.fetched_at,
                                             r.payload))
                    for item in r.payload.get("response", {}).get("store_items", []):
                        cand = parse_store_item(item, today)
                        if cand:
                            candidates.append(cand)
                    if len(records) >= 200:     # mỗi file 200 lô
                        key = storage.write_records("steam_web_api", "store_items", run_id,
                                                    records, part=part)
                        stats.loaded += load_key(conn, storage, key)
                        records, part = [], part + 1
                    if n % 100 == 0:
                        log.info("GetItems %d/%d lô, %d ứng viên", n, len(batches),
                                 len(candidates))
                pool.shutdown()
                if records:
                    key = storage.write_records("steam_web_api", "store_items", run_id,
                                                records, part=part)
                    stats.loaded += load_key(conn, storage, key)

            rows = select_games(candidates, today, top_n, new_n, new_min_reviews)
            write_seed(rows, output, today)
            status = tracker.finish()
        except Exception as exc:
            tracker.finish(fatal=f"{type(exc).__name__}: {exc}"[:500])
            raise

    groups = {g: sum(1 for _, gg in rows if gg == g) for g in ("top_reviews", "new_release")}
    new_pool = sum(1 for c in candidates if c.release_date
                   and today - timedelta(days=365) <= c.release_date
                   and c.review_count >= new_min_reviews)
    summary = {"run_id": str(run_id), "status": status, "game_apps": len(appids),
               "candidates": len(candidates), "selected": len(rows), **groups,
               "new_release_pool_ge_threshold": new_pool,
               "min_reviews_top": min((c.review_count for c, g in rows if g == "top_reviews"),
                                      default=None),
               "min_reviews_new": min((c.review_count for c, g in rows if g == "new_release"),
                                      default=None),
               "errors": len(stats.errors)}
    log.info("Kết quả: %s", summary)
    return summary


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--output", type=Path, default=SEED_TRACKED_GAMES)
    ap.add_argument("--top", type=int, default=TOP_N)
    ap.add_argument("--new", type=int, default=NEW_N)
    ap.add_argument("--new-min-reviews", type=int, default=NEW_MIN_REVIEWS)
    ap.add_argument("--no-reuse-raw", action="store_true",
                    help="gọi lại GetItems cho mọi app, không dùng raw đã có trong ngày")
    a = ap.parse_args()
    print(json.dumps(run(a.output, a.top, a.new, a.new_min_reviews, not a.no_reuse_raw),
                     ensure_ascii=False))


if __name__ == "__main__":
    main()
