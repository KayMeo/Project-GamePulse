"""Scheduler local (APScheduler) – chạy trước khi có Prefect trên EC2.

    python -m gamepulse_pipeline.scheduler            # chạy liên tục theo lịch (UTC)
    python -m gamepulse_pipeline.scheduler --run-now  # thêm 1 vòng người chơi ngay khi khởi động

Lịch (UTC):
    ingest_players_hourly  mỗi giờ, phút 05
    transform_hourly       mỗi giờ, phút 20  (dbt build +tag:hourly)
    daily_pipeline         01:00             (store → reviews → ITAD → dbt build)
    retry_worker           mỗi 30 giây       (admin.retry_request từ Admin Dashboard)

Job chỉ là hàm Python thuần; scheduler chỉ bọc bên ngoài.
"""

from __future__ import annotations

import argparse
import logging
import logging.handlers
import signal
from datetime import UTC, datetime

from apscheduler.executors.pool import ThreadPoolExecutor
from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger

from gamepulse_pipeline import retry_worker
from gamepulse_pipeline.flows import daily, ingest_players
from gamepulse_pipeline.flows.dbt_runner import run_dbt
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


def transform_hourly_job() -> None:
    try:
        run_dbt(["build", "--select", "+tag:hourly"], flow_name="transform_hourly")
    except Exception:
        log.exception("transform_hourly lỗi")


def daily_job() -> None:
    try:
        daily.run()
    except Exception:
        log.exception("daily_pipeline lỗi")


def retry_job() -> None:
    try:
        retry_worker.poll()
    except Exception:
        log.exception("retry_worker lỗi")


def build_scheduler() -> BlockingScheduler:
    sched = BlockingScheduler(
        timezone=UTC,
        executors={
            "default": ThreadPoolExecutor(max_workers=1),
        },
    )
    common = {"max_instances": 1, "coalesce": True}
    sched.add_job(players_job, CronTrigger(minute=5, timezone=UTC),
                  id="ingest_players_hourly", misfire_grace_time=15 * 60, **common)
    sched.add_job(transform_hourly_job, CronTrigger(minute=20, timezone=UTC),
                  id="transform_hourly", misfire_grace_time=15 * 60, **common)
    sched.add_job(daily_job, CronTrigger(hour=1, minute=0, timezone=UTC),
                  id="daily_pipeline", misfire_grace_time=3 * 3600, **common)
    sched.add_job(retry_job, IntervalTrigger(seconds=30), id="retry_worker", **common)
    return sched


def main() -> None:
    ap = argparse.ArgumentParser(description="GamePulse local scheduler")
    ap.add_argument("--run-now", action="store_true", help="chạy 1 vòng ngay khi khởi động")
    args = ap.parse_args()
    setup_logging()
    try:
        retry_worker.startup()     # yêu cầu 'running' bị bỏ dở → failed
    except Exception:
        log.exception("retry_worker.startup lỗi")
    sched = build_scheduler()
    if args.run_now:
        sched.add_job(players_job, id="ingest_players_now",
                      next_run_time=datetime.now(UTC))
    log.info("Scheduler khởi động: players :05, dbt hourly :20, daily 01:00 (UTC), retry 30s. Ctrl+C để dừng.")

    def handle_shutdown(signum, frame) -> None:
        log.info("Received shutdown signal: %s", signum)
        raise SystemExit(0)

    signal.signal(signal.SIGTERM, handle_shutdown)

    try:
        sched.start()
    except (KeyboardInterrupt, SystemExit):
        log.info("Scheduler đang dừng...")
    finally:
        if sched.running:
            sched.shutdown(wait=True)
        log.info("Scheduler đã dừng.")


if __name__ == "__main__":
    main()
