# infra/db – schema, bảng, user

Được `docker-compose.dev.yml` chạy tự động (theo thứ tự tên file) khi tạo database local lần đầu.

| File | Nội dung |
|---|---|
| `01_schemas_extensions.sql` | 5 schema + `pg_trgm` |
| `02_core_tables.sql` | 17 bảng `core` |
| `03_marts_tables.sql` | 11 bảng `marts` – **hợp đồng Data ↔ App** |
| `04_raw_ops_tables.sql` | `raw.api_response`, `ops.*` |
| `05_roles_grants.sql` | User `pipeline`, `catalog_ro`, `analytics_ro` + quyền; chuyển quyền sở hữu bảng cho `pipeline` |

## Kết nối local

| User | Mật khẩu | Dùng cho | Quyền |
|---|---|---|---|
| `postgres` | `postgres_local` | Quản trị | Toàn quyền |
| `pipeline` | `pipeline_local` | pipeline, dbt | Đọc + ghi |
| `catalog_ro` | `catalog_local` | catalog-service | Chỉ đọc `core`, `marts` |
| `analytics_ro` | `analytics_local` | analytics-service | Chỉ đọc `marts`, `ops` |

Mật khẩu chỉ dùng ở local. Production đặt mật khẩu riêng, không commit.

## Lưu ý

- Bảng `core` và `marts` ở đây là **mẫu để dev**. Trên production chúng do dbt tạo, nhưng **tên cột và kiểu giữ đúng như các file này**.
- Sửa file `.sql` → chạy lại từ đầu: `docker compose -f docker-compose.dev.yml down -v && docker compose -f docker-compose.dev.yml up -d`.
- Cột tỷ lệ (`*_ratio`, `*growth*`, `player_reach`) lưu dạng 0..1. Cột tăng trưởng có thể `NULL` khi chưa đủ 14 ngày dữ liệu.
