#!/usr/bin/env bash
# Entrypoint for EventBridge Scheduler + SSM Run Command.
# Usage: run-pipeline-job.sh <players|hourly|daily>
set -euo pipefail

JOB="${1:-}"
APP_DIR="${APP_DIR:-$HOME/Project-GamePulse/Project-GamePulse}"
cd "$APP_DIR"

COMPOSE=(docker compose -f docker-compose.prod.yml --env-file .env.prod --profile collection)

case "$JOB" in
  players)
    exec "${COMPOSE[@]}" run --rm pipeline python -m gamepulse_pipeline.flows.ingest_players
    ;;
  hourly)
    exec "${COMPOSE[@]}" run --rm pipeline dbt build --project-dir /app/dbt --profiles-dir /app/dbt --select +tag:hourly --target prod
    ;;
  daily)
    exec "${COMPOSE[@]}" run --rm pipeline python -m gamepulse_pipeline.flows.daily
    ;;
  *)
    echo "Usage: $0 <players|hourly|daily>" >&2
    exit 2
    ;;
esac
