# CLAUDE.md – hướng dẫn cho Claude Code

> Kiến trúc: `docs/kien-truc-he-thong.md`. Kế hoạch và đặc tả phần Data: `docs/data-plan.md`.
> Mỗi thư mục chính có CLAUDE.md riêng (`pipeline/`, `dbt/`, `services/analytics/`) với quy tắc chi tiết.

## Trạng thái hiện tại: local-first

AWS chưa dựng. Pipeline chạy trên máy local: Postgres trong Docker, bản gốc lưu ở `data/raw/` (`RAW_STORAGE=local`), lập lịch bằng scheduler đơn giản. Code phải chuyển sang S3/RDS chỉ bằng biến môi trường, không sửa code.

## Dự án

**GamePulse** – nền tảng dữ liệu game PC (Steam, IsThereAnyDeal, IGDB, SteamSpy). Monorepo, 2 người: **Data** (pipeline, dbt, analytics-service) và **App** (catalog-service, frontend, gateway, CI/CD).
## Stack (đã chốt – không tự ý thay)

- Pipeline: Python 3.12, httpx, Prefect, boto3 (S3), psycopg
- Biến đổi: dbt-core + dbt-postgres
- Database: PostgreSQL 16 (RDS prod, Docker local)
- Backend: Node.js LTS + TypeScript + **Express**; DB qua **Kysely** (+ kysely-codegen); validate + OpenAPI bằng **zod**; log bằng **pino**
- Frontend: **Vue 3** + Vite + TypeScript + Vue Router + Pinia + ECharts (`vue-echarts`)
- Gateway: Caddy. Hạ tầng: 1 EC2 + RDS + S3 (us-east-1), Docker Compose
- **Không dùng ORM** (Prisma, TypeORM, Sequelize). **Không dùng** FastAPI, Next.js, Kubernetes.

## Quy tắc bắt buộc

1. **Ranh giới Data/App là schema database.** Python và Node không gọi nhau, không dùng chung code.
2. **Backend chỉ đọc** (`catalog_ro`, `analytics_ro`). Không viết INSERT/UPDATE/DELETE trong services. **Ngoại lệ đã duyệt:** `services/admin` (user `admin_svc`) được ghi, **chỉ vào schema `admin`**; xem `services/admin/README.md`.
3. **Không import chéo** giữa `services/catalog` và `services/analytics`.
4. Trong service: `routes → controllers → services → repositories`. **Chỉ `repositories/` chạm database.**
5. File `src/db/types.generated.ts` do kysely-codegen sinh – **không sửa tay**.
6. Bảng `marts.*` là hợp đồng (xem `infra/db/03_marts_tables.sql`). Không đổi tên/xoá cột khi chưa được đồng ý.
7. Dữ liệu `raw` chỉ thêm, không sửa. Pipeline phải idempotent.
8. Không ghi 0 hay nội suy khi thiếu dữ liệu người chơi; thiếu thì không có dòng.
9. Chỉ số cần N ngày dữ liệu mà chưa đủ → trả `null` + `insufficientData: true`.
10. **Không chi tiền thật**, không dùng API/dịch vụ trả phí. Không commit secret.

## Quy ước API

- Đường dẫn công khai `/api/catalog/*`, `/api/analytics/*` (Caddy gỡ prefix).
- JSON camelCase; thời gian ISO 8601 UTC; tiền `{ amount, currency }`.
- Phân trang `?page&pageSize` (tối đa 100) → `meta: { page, pageSize, total, dataAsOf }`.
- Lỗi: `{ "error": { "code", "message", "requestId" } }`. Mỗi service có `GET /health`.

## Quy ước dữ liệu

- Thời gian `timestamptz` UTC. Tiền `numeric(10,2)` + `currency`. Tỷ lệ lưu 0..1.
- Lịch sử giá: SCD Type 2 trong `core.fact_price_history`, dựng lại mỗi ngày từ observations (không dùng dbt snapshot).
- Thể loại: một game tính đầy đủ vào mọi thể loại; mặc định hệ phân loại Steam.
- Mỗi chỉ số có nhãn `provided` / `derived` / `estimated` (xem `dbt/seeds/metric_catalog.csv`).

## Giao diện

Tiếng Anh. Mỗi trang xử lý đủ loading / có dữ liệu / rỗng / lỗi. Bộ lọc nằm trên URL.

## Lệnh thường dùng

```bash
docker compose -f docker-compose.dev.yml up -d     # database local
npm run dev -w services/catalog                    # chạy catalog-service
npm run dev -w services/analytics                  # chạy analytics-service
npm run dev -w frontend                            # chạy frontend
```
