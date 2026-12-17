"""Scheduler local (APScheduler) – chạy trước khi có Prefect trên EC2.

    python -m gamepulse_pipeline.scheduler            # chạy liên tục, người chơi mỗi giờ phút 05 UTC
    python -m gamepulse_pipeline.scheduler --run-now  # chạy 1 vòng ngay khi khởi động, rồi theo lịch

Job chỉ là hàm Python thuần; scheduler chỉ bọc bên ngoài.
"""

from __future__ import annotations

import argparse
import logging
import logging.handlers
from datetime import datetime, timezone

from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger

from gamepulse_pipeline.flows import ingest_players
from gamepulse_pipeline.settings import PIPELINE_DIR

log = logging.getLogger("gamepulse_pipeline.scheduler")


def setup_logging() -> None:
    log_dir = PIPELINE_DIR / "logs"
    log_dir.mkdir(exist_ok=True)
    fmt = logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s")
    root = logging.getLogger()
    root.setLevel(logging.INFO)
    console = logging.StreamHandler()
    console.setFormatter(fmt)
    file = logging.handlers.TimedRotatingFileHandler(
        log_dir / "scheduler.log", when="midnight", backupCount=14, encoding="utf-8", utc=True)
    file.setFormatter(fmt)
    root.handlers[:] = [console, file]
    logging.getLogger("apscheduler").setLevel(logging.WARNING)


def players_job() -> None:
    try:
        ingest_players.run()
    except Exception:   # lỗi 1 vòng không làm dừng scheduler; đã ghi ops.pipeline_run
        log.exception("ingest_players lỗi")


def build_scheduler() -> BlockingScheduler:
    sched = BlockingScheduler(timezone=timezone.utc)
    sched.add_job(players_job, CronTrigger(minute=5, timezone=timezone.utc),
                  id="ingest_players_hourly", max_instances=1, coalesce=True,
                  misfire_grace_time=15 * 60)
    return sched


def main() -> None:
    ap = argparse.ArgumentParser(description="GamePulse local scheduler")
    ap.add_argument("--run-now", action="store_true", help="chạy 1 vòng ngay khi khởi động")
    args = ap.parse_args()
    setup_logging()
    sched = build_scheduler()
    if args.run_now:
        sched.add_job(players_job, id="ingest_players_now",
                      next_run_time=datetime.now(timezone.utc))
    log.info("Scheduler khởi động: ingest_players_hourly mỗi giờ phút 05 (UTC). Ctrl+C để dừng.")
    try:
        sched.start()
    except (KeyboardInterrupt, SystemExit):
        log.info("Scheduler dừng.")


if __name__ == "__main__":
    main()
