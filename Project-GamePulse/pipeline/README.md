# pipeline (Data)

Thu thập dữ liệu từ Steam, IsThereAnyDeal (IGDB, SteamSpy: Phiên 4) → bản gốc (local `data/raw/` hoặc S3) → `raw.api_response` → dbt.
Hiện chạy **local-first** bằng scheduler APScheduler; sau này điều phối bằng Prefect trên EC2.

## Cài đặt (Windows, PowerShell)

```powershell
cd pipeline
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev,dbt]"
```

Biến môi trường đọc từ `.env` ở thư mục gốc (`Project-GamePulse/.env`): `DATABASE_URL_PIPELINE`, `STEAM_API_KEY`, `ITAD_API_KEY`, `RAW_STORAGE`, `LOCAL_RAW_DIR`, `S3_BUCKET`, `TWITCH_CLIENT_ID`/`TWITCH_CLIENT_SECRET` (tuỳ chọn, thiếu thì IGDB bỏ qua), `PG_DUMP_PATH` (tuỳ chọn, cho bước dump).

## Lệnh

```powershell
# Scheduler chạy liên tục (UTC): người chơi :05, dbt hourly :20, job hằng ngày 01:00, retry 30 s.
# Chạy trong một cửa sổ PowerShell riêng (không phụ thuộc Claude Code); dừng bằng Ctrl+C.
# Log: pipeline\logs\scheduler.log
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-scheduler.ps1

# Hoặc chạy trực tiếp
.\.venv\Scripts\python.exe -m gamepulse_pipeline.scheduler

# Như trên, nhưng chạy 1 vòng ngay khi khởi động
.\.venv\Scripts\python.exe -m gamepulse_pipeline.scheduler --run-now

# Chạy job người chơi 1 lần (thử với 5 game: --limit 5)
.\.venv\Scripts\python.exe -m gamepulse_pipeline.flows.ingest_players

# Job hằng ngày chạy tay: store → reviews → ITAD → dbt build (hoặc 1 bước: --only store|reviews|itad|dbt)
# ITAD lần đầu tự backfill lịch sử 2 năm, các lần sau chỉ lấy phần mới.
.\.venv\Scripts\python.exe -m gamepulse_pipeline.flows.daily
.\.venv\Scripts\python.exe -m gamepulse_pipeline.flows.daily --only itad --limit 5

# dbt bằng tay (profiles: copy ..\dbt\profiles.yml.example ..\dbt\profiles.yml; mặc định user pipeline local)
cd ..\dbt; ..\pipeline\.venv\Scripts\dbt.exe build --profiles-dir .; ..\pipeline\.venv\Scripts\dbt.exe source freshness --profiles-dir .; cd ..\pipeline

# Retry worker (scheduler đã tự chạy mỗi 30 s; lệnh này xử lý hết hàng đợi rồi thoát)
.\.venv\Scripts\python.exe -m gamepulse_pipeline.retry_worker --once

# Dump core + marts cho App (tự chạy sau dbt build trong job hằng ngày) → data\dumps\dt=YYYY-MM-DD\
# cần PG_DUMP_PATH trong .env (hoặc pg_dump trong PATH)
.\.venv\Scripts\python.exe -m gamepulse_pipeline.flows.daily --only dump

# Chọn lại danh sách ~1.000 game → dbt/seeds/tracked_games.csv (chạy tay, 1 lần)
.\.venv\Scripts\python.exe -m gamepulse_pipeline.flows.bootstrap_tracked_games

# Unit test (không gọi API thật)
.\.venv\Scripts\python.exe -m pytest

# Spike: gọi thử mọi endpoint với 5 game, ghi tests/fixtures/
.\.venv\Scripts\python.exe scripts\spike.py
```

Máy phải bật và scheduler phải chạy thì mới có dữ liệu người chơi (lịch sử không lấy lại được). Có thể để scheduler chạy trong một cửa sổ PowerShell riêng hoặc tạo Task Scheduler của Windows gọi lệnh trên khi đăng nhập.

## Cấu trúc `src/gamepulse_pipeline/`

| File / thư mục | Vai trò |
|---|---|
| `settings.py` | Đọc `.env` + `config/sources.yaml` |
| `collectors/base.py` | HTTP client chung: rate limiter theo nguồn, retry 5 lần + backoff/jitter (lỗi mạng, 429, 5xx), tôn trọng `Retry-After`, không retry 4xx khác, xoá key khỏi URL |
| `collectors/clients.py` | Tạo client cho từng nguồn |
| `collectors/steam_players.py` | Người chơi hiện tại; lỗi → bỏ qua game (không ghi 0) |
| `collectors/steam_store.py` | appdetails, 1 game/request (lưu cả `success: false` = game bị gỡ) |
| `collectors/steam_reviews.py` | D-040: `GetItems` (tổng, %) + `GetAppReviews` (`languages[0]=all`, `purchase_type` 0/1 theo `counts_all_purchases`) |
| `collectors/itad.py` | lookup (cache trong raw), giá hiện tại (lô 200), lịch sử (since) |
| `raw_queries.py` | Đọc lại raw để không gọi lặp (map ITAD, mốc since) |
| `storage/__init__.py` | Lưu NDJSON gzip local/S3, cùng key |
| `storage/raw_loader.py` | Nạp file vào `raw.api_response` (idempotent) |
| `ops/run_tracker.py` | Ghi `ops.pipeline_run`; > 10% lỗi → `failed` |
| `tracked_games.py` | Danh sách game: `admin.tracked_game WHERE is_active`, rỗng thì seed CSV |
| `flows/ingest_players.py` | Job người chơi |
| `flows/daily.py` | Job hằng ngày: store → reviews → ITAD → dbt build |
| `flows/common.py` | Khung flow: ops.pipeline_run + ghi/nạp raw |
| `flows/dbt_runner.py` | Chạy dbt như 1 lần chạy trong ops.pipeline_run; ghi kết quả test vào `ops.data_quality_result` |
| `flows/dump.py` | pg_dump core + marts cho App (local, + S3 khi `RAW_STORAGE=s3`) |
| `retry_worker.py` | Nhận `admin.retry_request` (DB_CONTRACT.md), chỉ chạy flow trong danh sách cho phép |
| `flows/bootstrap_tracked_games.py` | Chọn game (D-019) |
| `scheduler.py` | APScheduler |
| `../scripts/start-scheduler.ps1` | Khởi động scheduler trong cửa sổ riêng (venv, log) |

## Quy ước key bản gốc

```
raw/source=<nguồn>/endpoint=<endpoint>/dt=YYYY-MM-DD/run_id=<uuid>/part-0001.ndjson.gz
```

Local: `data/raw/source=...` (`LOCAL_RAW_DIR=./data/raw`). S3: `s3://<bucket>/raw/source=...`. Mỗi dòng: `{request_key, params, http_status, fetched_at, payload}`.

## Lịch chạy (UTC)

| Job | Lịch | Trạng thái |
|---|---|---|
| `ingest_players_hourly` | Mỗi giờ, phút 05 | ✅ Phiên 1 |
| `transform_hourly` (dbt `+tag:hourly`) | Mỗi giờ, phút 20 | ✅ Phiên 2 |
| `daily_pipeline` (store → reviews → ITAD → dbt build → dump) | 01:00 | ✅ Phiên 2–3 |
| `retry_worker` | Mỗi 30 giây | ✅ Phiên 3 |
| `ingest_igdb_weekly`, `ingest_steamspy_weekly` | Chủ nhật | Phiên 4 |
| `bootstrap_tracked_games` | Chạy tay 1 lần | ✅ |
| Backfill lịch sử ITAD | Tự động trong `daily` (game chưa có lịch sử → 2 năm) | ✅ |
