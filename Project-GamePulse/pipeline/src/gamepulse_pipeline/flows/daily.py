"""Job hằng ngày (01:00 UTC): store → reviews → ITAD → dbt build → dump core+marts.

Mỗi bước là 1 lần chạy riêng trong ops.pipeline_run; bước lỗi không chặn bước sau.

    python -m gamepulse_pipeline.flows.daily                  # cả chuỗi
    python -m gamepulse_pipeline.flows.daily --only itad      # 1 bước: store|reviews|itad|dbt|dump
    python -m gamepulse_pipeline.flows.daily --only itad --limit 5

ITAD: lần đầu lấy lịch sử 2 năm (= backfill), các lần sau từ lần lấy trước (chồng 1 ngày).
"""

from __future__ import annotations

import argparse
import json
import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from gamepulse_pipeline import raw_queries
from gamepulse_pipeline.collectors import clients, itad, steam_reviews, steam_store
from gamepulse_pipeline.flows.common import Batch, FlowContext, run_flow
from gamepulse_pipeline.flows.dbt_runner import run_dbt
from gamepulse_pipeline.settings import get_settings

log = logging.getLogger(__name__)

HISTORY_BACKFILL_DAYS = 730
HISTORY_OVERLAP = timedelta(days=1)


def ingest_store(limit: int | None = None) -> dict[str, Any]:
    s = get_settings()

    def body(ctx: FlowContext) -> list[Batch]:
        with clients.steam_store(s) as c:
            return [steam_store.collect(c, [g.steam_appid for g in ctx.games], s.country_code)]

    return run_flow("ingest_store_daily", "steam_store", body, limit)


def ingest_reviews(limit: int | None = None) -> dict[str, Any]:
    s = get_settings()
    s.require("STEAM_API_KEY")

    def body(ctx: FlowContext) -> list[Batch]:
        appids = [g.steam_appid for g in ctx.games]
        with clients.steam_web_api(s) as c:
            items = steam_reviews.collect_store_items(c, appids, s.steam_api_key, s.country_code)
        all_purchases = steam_reviews.counts_all_purchases(r.payload for r in items.records)
        with clients.steam_reviews(s) as c:
            reviews = steam_reviews.collect_app_reviews(c, appids, s.steam_api_key,
                                                        all_purchases)
        return [items, reviews]

    return run_flow("ingest_reviews_daily", "steam", body, limit)


def history_plan(mapped: dict[int, str], last_fetch: dict[str, datetime],
                 now: datetime) -> list[tuple[str, datetime]]:
    plan = []
    for itad_id in sorted(set(mapped.values())):
        last = last_fetch.get(itad_id)
        since = (last - HISTORY_OVERLAP) if last else now - timedelta(days=HISTORY_BACKFILL_DAYS)
        plan.append((itad_id, since))
    return plan


def ingest_itad(limit: int | None = None, history: bool = True) -> dict[str, Any]:
    s = get_settings()
    s.require("ITAD_API_KEY")

    def body(ctx: FlowContext) -> list[Batch]:
        appids = [g.steam_appid for g in ctx.games]
        known = raw_queries.itad_map(ctx.conn)
        to_lookup = [a for a in appids if not known.get(a)]   # chưa tra hoặc lần trước null
        batches: list[Batch] = []
        with clients.itad(s, with_key=False) as c:
            lookup = itad.collect_lookup(c, to_lookup)
        batches.append(lookup)
        for rec in lookup.records:
            for k, v in rec.payload.items():
                if k.startswith("app/"):
                    known[int(k[4:])] = v
        mapped = {a: known[a] for a in appids if known.get(a)}
        log.info("ITAD: %d/%d game có id (%d tra mới)", len(mapped), len(appids), len(to_lookup))
        ids = sorted(set(mapped.values()))
        with clients.itad(s) as c:
            batches.append(itad.collect_prices(c, ids, s.country_code))
            if history:
                plan = history_plan(mapped, raw_queries.itad_history_last_fetch(ctx.conn),
                                    datetime.now(UTC))
                batches.append(itad.collect_history(c, plan, s.country_code))
        return batches

    return run_flow("ingest_itad_daily", "itad", body, limit)


STEPS = {"store": ingest_store, "reviews": ingest_reviews, "itad": ingest_itad}


def run(only: str | None = None, limit: int | None = None) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    for name, fn in STEPS.items():
        if only and only != name:
            continue
        try:
            results.append(fn(limit))
        except Exception as exc:     # đã ghi failed vào ops.pipeline_run
            log.exception("Bước %s lỗi", name)
            results.append({"flow": name, "status": "failed", "error": type(exc).__name__})
    if only in (None, "dbt"):
        results.append(run_dbt(["build"], flow_name="transform_daily"))
    if only in (None, "dump"):
        dbt_ok = only == "dump" or results[-1].get("status") == "success"
        if dbt_ok:
            try:
                from gamepulse_pipeline.flows import dump

                results.append(dump.run())
            except Exception as exc:     # đã ghi failed vào ops.pipeline_run
                log.exception("Bước dump lỗi")
                results.append({"flow": "dump", "status": "failed", "error": type(exc).__name__})
        else:
            log.warning("Bỏ qua dump vì dbt build không thành công")
    return results


def main() -> None:
    logging.basicConfig(level=logging.INFO,
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    ap = argparse.ArgumentParser(description="Job hằng ngày")
    ap.add_argument("--only", choices=[*STEPS, "dbt", "dump"])
    ap.add_argument("--limit", type=int)
    a = ap.parse_args()
    print(json.dumps(run(a.only, a.limit), ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
