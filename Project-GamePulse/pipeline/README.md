# pipeline (Data)

Thu thập dữ liệu từ Steam, IsThereAnyDeal, IGDB, SteamSpy → S3 (raw) → `raw.api_response` → dbt. Điều phối bằng Prefect.

## Cài đặt

```bash
cd pipeline
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev,dbt]"
```

## Cấu trúc `src/gamepulse_pipeline/`

| Thư mục | Vai trò |
|---|---|
| `collectors/` | `base.py` (HTTP client: timeout, retry + backoff, rate limiter, tôn trọng `Retry-After`), `steam_players.py`, `steam_store.py`, `steam_reviews.py`, `itad.py`, `igdb.py`, `steamspy.py` |
| `storage/` | `s3_writer.py` (NDJSON gzip theo quy ước key), `raw_loader.py` (S3 → `raw.api_response`, hỗ trợ replay) |
| `ops/` | `run_tracker.py` (ghi `ops.pipeline_run`) |
| `flows/` | Flow Prefect – chỉ gọi các hàm ở trên |
| `config/` | `sources.yaml` – rate limit, lịch chạy, ngưỡng lỗi |

## Quy ước S3

```
s3://<bucket>/raw/source=<nguồn>/endpoint=<endpoint>/dt=YYYY-MM-DD/run_id=<uuid>/part-0001.ndjson.gz
s3://<bucket>/dumps/dt=YYYY-MM-DD/core_marts.dump
```

## Lịch chạy (UTC)

| Flow | Lịch |
|---|---|
| `ingest_players_hourly` | Mỗi giờ, phút 05 |
| `transform_hourly` (dbt tag:hourly) | Mỗi giờ, phút 20 |
| `daily_pipeline` (store → reviews → ITAD → dbt build → dump) | 01:00 |
| `ingest_igdb_weekly`, `ingest_steamspy_weekly` | Chủ nhật 03:00, 04:00 |
| `bootstrap_tracked_games`, `backfill_itad_history` | Chạy tay 1 lần |

Chi tiết: `docs/kien-truc-he-thong.md` mục 11 và tài liệu Bước 7 trong project.
