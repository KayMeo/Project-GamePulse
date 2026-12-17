"""Job người chơi mỗi giờ: danh sách game → Steam → raw (local/S3) → raw.api_response → ops.

Chạy 1 lần:  python -m gamepulse_pipeline.flows.ingest_players [--limit N]
"""

from __future__ import annotations

import argparse
import json
import logging
import time
from pathlib import Path
from typing import Any

from gamepulse_pipeline import db
from gamepulse_pipeline.collectors import clients, steam_players
from gamepulse_pipeline.ops.run_tracker import RunTracker
from gamepulse_pipeline.settings import SEED_TRACKED_GAMES, get_settings
from gamepulse_pipeline.storage import get_storage
from gamepulse_pipeline.storage.raw_loader import load_key
from gamepulse_pipeline.tracked_games import load_tracked_games

log = logging.getLogger(__name__)

FLOW_NAME = "ingest_players_hourly"


def run(limit: int | None = None, seed: Path = SEED_TRACKED_GAMES) -> dict[str, Any]:
    settings = get_settings()
    settings.require("STEAM_API_KEY")
    storage = get_storage(settings)
    t0 = time.perf_counter()
    with db.connect() as conn:
        tracker = RunTracker(conn, FLOW_NAME, steam_players.SOURCE, settings.error_threshold_pct)
        run_id = tracker.start()
        try:
            games, origin = load_tracked_games(conn, seed)
            if limit:
                games = games[:limit]
            if not games:
                raise RuntimeError("Không có game nào để thu thập (admin.tracked_game và seed rỗng)")
            tracker.stats.total = len(games)
            with clients.steam_web_api(settings) as client:
                result = steam_players.collect(client, [g.steam_appid for g in games],
                                               settings.steam_api_key)
            tracker.stats.fetched = len(result.records)
            for e in result.errors:
                tracker.stats.add_error(e)
            if result.records:
                key = storage.write_records(steam_players.SOURCE, steam_players.ENDPOINT,
                                            run_id, result.records)
                tracker.stats.loaded = load_key(conn, storage, key)
            status = tracker.finish()
        except Exception as exc:
            tracker.finish(fatal=f"{type(exc).__name__}: {exc}"[:500])
            raise
    summary = {"run_id": str(run_id), "status": status, "games_source": origin,
               "games": len(games), "fetched": tracker.stats.fetched,
               "loaded": tracker.stats.loaded, "errors": len(tracker.stats.errors),
               "duration_s": round(time.perf_counter() - t0, 1)}
    log.info("ingest_players: %s", summary)
    return summary


def main() -> None:
    logging.basicConfig(level=logging.INFO,
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    ap = argparse.ArgumentParser(description="Thu thập số người chơi hiện tại (1 lần)")
    ap.add_argument("--limit", type=int, default=None, help="chỉ N game đầu (thử nghiệm)")
    ap.add_argument("--seed", type=Path, default=SEED_TRACKED_GAMES,
                    help="seed CSV dùng khi admin.tracked_game rỗng")
    a = ap.parse_args()
    print(json.dumps(run(a.limit, a.seed), ensure_ascii=False))


if __name__ == "__main__":
    main()
