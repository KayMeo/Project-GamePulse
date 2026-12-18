# CLAUDE.md – hướng dẫn cho Claude Code

> Kiến trúc: `docs/kien-truc-he-thong.md`. Kế hoạch và đặc tả phần Data: `docs/data-plan.md`.
> Mỗi thư mục chính có CLAUDE.md riêng (`pipeline/`, `dbt/`, `services/analytics/`) với quy tắc chi tiết.

## Trạng thái hiện tại: local-first

AWS chưa dựng. Pipeline chạy trên máy local, bản gốc lưu ở `data/raw/` (`RAW_STORAGE=local`), lập lịch bằng scheduler đơn giản (APScheduler). Code phải chuyển sang S3/RDS chỉ bằng biến môi trường, không sửa code.

**Máy phần Data (Windows, PowerShell):**
- **Không dùng Docker** (máy thiếu dung lượng). PostgreSQL 18 cài trực tiếp, port 5432, user `postgres` (mật khẩu do người dùng cung cấp trong chat; dùng qua `PGPASSWORD`, **không ghi vào repo**). Công cụ client ở `D:\PostGre\bin` (`psql.exe`, `pg_dump.exe`, `pg_restore.exe`).
- Database `gamepulse` đã tạo; schema dựng bằng cách chạy lần lượt `infra/db/01..06*.sql` bằng `psql` (xem Lệnh thường dùng). Không gọi `docker compose`.
- `psql` không nằm trong PATH: dùng đường dẫn đầy đủ ở trên.
- Python dùng môi trường ảo `pipeline/.venv`. Đường dẫn trong code dùng `pathlib`, không viết cứng `/` hay `\\`.
- **Không đọc, in hay commit `.env`.** Chỉ nạp bằng python-dotenv. Thiếu key nào thì báo tên biến, không hỏi giá trị.
- Key hiện có: Steam, ITAD. **Chưa có Twitch/IGDB** → collector IGDB phải tự bỏ qua khi thiếu key (ghi log cảnh báo, không lỗi).

## Ghi tiến độ

- Luôn duy trì `docs/progress.md` gồm: phiên hiện tại, việc đã xong (kèm commit hash), việc đang làm dở, quyết định người dùng đã trả lời, lỗi/vấn đề còn mở.
- Cập nhật file này sau mỗi bước xong và trước khi dừng.
- Khi bắt đầu hoặc sau khi context bị compact: đọc `docs/progress.md` trước khi làm tiếp.
- Sau mỗi lần cập nhật `docs/progress.md`, cập nhật dashboard tiến độ (artifact riêng tư, slug `82342cd6-6bf2-4840-b33a-5369cf705c61`, https://claude.ai/artifact/H5XoS1toyWEi3rNfEMAbfv): chạy `pipeline\.venv\Scripts\python.exe pipeline\scripts\progress_to_json.py`, tải các file trong `data/progress-dashboard/` lên bằng `upload_asset`, rồi `update` `source.url` và `updated` của các dataset `status`, `phases`, `tasks`, `decisions`, `issues`. Giữ đúng định dạng các bảng trong `progress.md` (phiên, việc, quyết định, vấn đề có cột Thuộc + Mức) vì script đọc chúng.

## Quy trình Git

- Repo dùng cấu trúc lồng: mọi thứ nằm trong thư mục `Project-GamePulse/`. **Không di chuyển/đổi cấu trúc.**
- Nhánh: `main` (ổn định) ← `integration` (gộp của team) ← nhánh tính năng. Phần Data làm trên **`feature/data`**.
- Chỉ push lên `feature/data`; gộp vào `integration` qua Pull Request. **Không push thẳng `main` hay `integration`.**
- Commit nhỏ, mô tả theo Conventional Commits (`feat(pipeline): ...`, `docs(data): ...`).

## Dự án

**GamePulse** – nền tảng dữ liệu game PC (Steam, IsThereAnyDeal, IGDB, SteamSpy). Monorepo, 2 người: **Data** (pipeline, dbt, analytics-service) và **App** (catalog-service, frontend, gateway, CI/CD).
## Stack (đã chốt – không tự ý thay)

- Pipeline: Python 3.12, httpx, Prefect, boto3 (S3), psycopg
- Biến đổi: dbt-core + dbt-postgres
- Database: PostgreSQL 16 (RDS prod, Docker local của team); máy Data dùng PostgreSQL 18 cài trực tiếp. SQL phải chạy được trên cả 16 và 18.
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
11. **Điều khoản ITAD:** không sửa số liệu giá lấy từ ITAD; giao diện phải ghi nguồn "Price data by IsThereAnyDeal" (có link) ở nơi hiển thị giá.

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

```powershell
# Máy Data (Windows, Postgres 18 cài trực tiếp) – dựng lại schema:
$env:PGPASSWORD="<mật khẩu postgres>"; $psql="D:\PostGre\bin\psql.exe"
Get-ChildItem infra\db\0*.sql | Sort-Object Name | ForEach-Object { & $psql -U postgres -d gamepulse -v ON_ERROR_STOP=1 -f $_.FullName }
```

```bash
docker compose -f docker-compose.dev.yml up -d     # database local (máy có Docker)
npm run dev -w services/catalog                    # chạy catalog-service
npm run dev -w services/analytics                  # chạy analytics-service
npm run dev -w frontend                            # chạy frontend
```
