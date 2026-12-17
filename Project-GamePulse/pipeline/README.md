# pipeline (Data)

Thu thập dữ liệu từ Steam, IsThereAnyDeal, IGDB, SteamSpy → bản gốc (local `data/raw/` hoặc S3) → `raw.api_response` → dbt.
Hiện chạy **local-first** bằng scheduler APScheduler; sau này điều phối bằng Prefect trên EC2.

## Cài đặt (Windows, PowerShell)

```powershell
cd pipeline
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
```

Biến môi trường đọc từ `.env` ở thư mục gốc (`Project-GamePulse/.env`): `DATABASE_URL_PIPELINE`, `STEAM_API_KEY`, `ITAD_API_KEY`, `RAW_STORAGE`, `LOCAL_RAW_DIR`, `S3_BUCKET`, `TWITCH_CLIENT_ID`/`TWITCH_CLIENT_SECRET` (tuỳ chọn, thiếu thì IGDB bỏ qua).

## Lệnh

```powershell
# Scheduler chạy liên tục: người chơi mỗi giờ phút 05 (UTC). Log: pipeline/logs/scheduler.log
.\.venv\Scripts\python.exe -m gamepulse_pipeline.scheduler

# Như trên, nhưng chạy 1 vòng ngay khi khởi động
.\.venv\Scripts\python.exe -m gamepulse_pipeline.scheduler --run-now

# Chạy job người chơi 1 lần (thử với 5 game: --limit 5)
.\.venv\Scripts\python.exe -m gamepulse_pipeline.flows.ingest_players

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
| `storage/__init__.py` | Lưu NDJSON gzip local/S3, cùng key |
| `storage/raw_loader.py` | Nạp file vào `raw.api_response` (idempotent) |
| `ops/run_tracker.py` | Ghi `ops.pipeline_run`; > 10% lỗi → `failed` |
| `tracked_games.py` | Danh sách game: `admin.tracked_game WHERE is_active`, rỗng thì seed CSV |
| `flows/ingest_players.py` | Job người chơi |
| `flows/bootstrap_tracked_games.py` | Chọn game (D-019) |
| `scheduler.py` | APScheduler |

## Quy ước key bản gốc

```
raw/source=<nguồn>/endpoint=<endpoint>/dt=YYYY-MM-DD/run_id=<uuid>/part-0001.ndjson.gz
```

Local: `data/raw/source=...` (`LOCAL_RAW_DIR=./data/raw`). S3: `s3://<bucket>/raw/source=...`. Mỗi dòng: `{request_key, params, http_status, fetched_at, payload}`.

## Lịch chạy (UTC)

| Job | Lịch | Trạng thái |
|---|---|---|
| `ingest_players_hourly` | Mỗi giờ, phút 05 | ✅ Phiên 1 |
| `transform_hourly` (dbt tag:hourly) | Mỗi giờ, phút 20 | Phiên 2–3 |
| `daily_pipeline` (store → reviews → ITAD → dbt build) | 01:00 | Phiên 2 |
| `ingest_igdb_weekly`, `ingest_steamspy_weekly` | Chủ nhật | Phiên 4 |
| `bootstrap_tracked_games`, `backfill_itad_history` | Chạy tay 1 lần | bootstrap ✅ |
