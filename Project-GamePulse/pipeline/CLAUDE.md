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
