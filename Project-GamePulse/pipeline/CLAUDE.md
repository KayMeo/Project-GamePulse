# pipeline/ – hướng dẫn cho Claude Code

Đặc tả đầy đủ: `docs/data-plan.md` (mục 1–3, 6).

- Python 3.12, package `gamepulse_pipeline` trong `src/`. Dùng httpx, psycopg, boto3 (chỉ khi `RAW_STORAGE=s3`), pyyaml, pydantic.
- Lưu bản gốc qua một interface chung (`storage/`), chọn backend bằng `RAW_STORAGE=local|s3`. Key giống nhau ở cả hai backend.
- Mọi request đi qua HTTP client chung trong `collectors/base.py` (rate limiter theo `config/sources.yaml`, retry/backoff, `Retry-After`). Không gọi httpx trực tiếp trong collector.
- Collector chỉ ghi bản gốc; **không** biến đổi dữ liệu, **không** ghi vào `core`/`marts` (việc của dbt).
- Mỗi lần chạy có `run_id` và một dòng trong `ops.pipeline_run`.
- Lỗi lấy dữ liệu người chơi → không ghi gì cho game đó (không ghi 0).
- Kết nối DB bằng user `pipeline` (`DATABASE_URL_PIPELINE`). Không commit `.env`, không in secret ra log.
- Test bằng response mẫu trong `tests/fixtures/`, không gọi API thật trong test.
- Danh sách game: đọc `admin.tracked_game WHERE is_active`; bảng rỗng thì dùng `dbt/seeds/tracked_games.csv`. Pipeline **chỉ đọc** bảng này.
- Retry: worker nhận `admin.retry_request` theo đúng SQL trong `services/admin/DB_CONTRACT.md`; chỉ được cập nhật `status`, `started_at`, `finished_at`, `new_run_id`, `message`.

## Môi trường máy Data
- Windows + PowerShell, Postgres 18 cài trực tiếp (không Docker). Venv ở `pipeline/.venv`.
- Scheduler (APScheduler) chạy bằng một lệnh, ví dụ `python -m gamepulse_pipeline.scheduler`; ghi rõ lệnh này vào `pipeline/README.md`.
- Thiếu key nguồn nào (vd. Twitch/IGDB) → bỏ qua nguồn đó, ghi cảnh báo, các nguồn khác vẫn chạy.

## IsThereAnyDeal (đã kiểm tra với OpenAPI chính thức v2.11.0)
- Base URL `https://api.isthereanydeal.com`; key qua header `ITAD-API-Key`.
- Giới hạn 1.000 request / 5 phút (tài khoản đã xác minh email); vượt → `429` + `Retry-After`. Cache, không gọi lặp.
- Map Steam appid → ITAD game id (uuid): `POST /lookup/id/shop/61/v1`, body `["app/<appid>", ...]` → `{ "app/<appid>": uuid | null }`. Không cần key. Lưu kết quả map, chỉ tra lại game mới.
- Giá hiện tại: `POST /games/prices/v3?country=US&shops=61`, body tối đa **200** id → mỗi game có `historyLow{all,y1,m3}` và `deals[]` (`price`, `regular`, `cut`, `timestamp`, `url`).
- Lịch sử giá: `GET /games/history/v2?id=<uuid>&country=US&shops=61&since=<ISO datetime>`. **Mặc định chỉ trả 3 tháng gần nhất** → lần đầu truyền `since` xa (vd. 2 năm), các lần sau truyền mốc lần chạy trước. 1 game / request.
- Tiền: dùng `amountInt` (cent) + `currency` để tránh lỗi số thực; `deal` có thể `null`.
- Steam = shop **61**. Không sửa số liệu giá (điều khoản ITAD).
