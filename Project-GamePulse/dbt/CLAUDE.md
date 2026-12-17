# dbt/ – hướng dẫn cho Claude Code

Đặc tả đầy đủ: `docs/data-plan.md` (mục 4) và `dbt/seeds/metric_catalog.csv`.

- Model `core` phải khớp đúng `infra/db/02_core_tables.sql`; model `marts` phải khớp đúng `infra/db/03_marts_tables.sql` (tên cột, kiểu). **Marts là hợp đồng với phần App: không đổi tên/xoá cột.**
- Thêm macro `generate_schema_name` để dùng tên schema cố định (`staging`, `core`, `marts`).
- Staging đọc `raw.api_response` (khai báo là source), parse JSONB, loại trùng giữ `fetched_at` mới nhất.
- Lịch sử giá: SCD Type 2 **dựng lại toàn bộ** từ `int_price_observations` bằng `LAG`/`LEAD`. Không dùng dbt snapshot.
- Chỉ số tăng trưởng cần 14 ngày dữ liệu → `NULL` khi chưa đủ. Không nội suy dữ liệu người chơi bị thiếu.
- Một game tính vào mọi thể loại của nó; mặc định taxonomy `steam`.
- Model player marts gắn `tags: ['hourly']`.
- Mỗi model `core`/`marts` có `schema.yml` mô tả cột + test (xem danh sách test bắt buộc trong `docs/data-plan.md`).
- Chạy bằng user `pipeline`. Tiền `numeric(10,2)`, tỷ lệ 0..1, thời gian `timestamptz` UTC.
- `is_active` của `core.dim_game` lấy từ `admin.tracked_game` khi bảng này có dữ liệu (xem `services/admin/DB_CONTRACT.md`).
