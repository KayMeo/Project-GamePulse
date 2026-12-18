# admin-service (Admin Dashboard)

API quản trị (Express + TypeScript + Kysely + zod) ở thư mục này, giao diện ở `admin-ui/` (Vue 3).
Cổng mặc định: API `3003`, UI dev `5174`.

- [API.md](API.md) – endpoint, quyền, mã lỗi
- [DB_CONTRACT.md](DB_CONTRACT.md) – hợp đồng database với Pipeline

Các lệnh dưới đây chạy ở **thư mục gốc của repo** (PowerShell).

## 1. Cài dependencies

Cần Node.js 24 LTS. Docker chỉ cần khi dùng Postgres local.

```powershell
npm ci
```

## 2. Cấu hình environment

```powershell
Copy-Item .env.example .env
```

| Biến | Bắt buộc | Mặc định | Ý nghĩa |
|---|---|---|---|
| `DATABASE_URL_ADMIN` | có | – | Kết nối của service (user `admin_svc`) |
| `DATABASE_URL_ADMIN_OWNER` | chỉ cho CLI | – | User sở hữu schema `admin`. Không đưa vào container service |
| `ADMIN_PORT` | không | `3003` | Cổng API (proxy của Vite trỏ cố định `3003`) |
| `NODE_ENV` | không | `development` | `production`: cookie có cờ `Secure`, cần HTTPS |
| `LOG_LEVEL` | không | `info` | |
| `DB_POOL_MAX` | không | `5` | Số kết nối tối đa |
| `CATALOG_HEALTH_URL` | không | `http://localhost:3001/health` | |
| `ANALYTICS_HEALTH_URL` | không | `http://localhost:3002/health` | |
| `SESSION_TTL_HOURS` | không | `8` | Thời hạn phiên đăng nhập |

Giá trị trong `.env.example` chỉ dùng cho local. Không commit `.env`.

## 3. Chạy database migration

Migration của Admin là [`infra/db/06_admin.sql`](../../infra/db/06_admin.sql). File chỉ tạo mới (schema `admin`,
role `admin_svc`, quyền đọc), không sửa bảng hay dữ liệu cũ, chạy lại nhiều lần được. Yêu cầu đã có `01`–`05`.

**Database local mới:** Docker tự chạy `01`–`06`.

```powershell
docker compose -f docker-compose.dev.yml up -d
```

**Database local đã tạo từ trước:** chạy riêng file 06 (không cần xoá dữ liệu).

```powershell
docker compose -f docker-compose.dev.yml exec -T db psql -U postgres -d gamepulse -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/06_admin.sql
```

**Database khác (vd. RDS):** chạy bằng user quản trị có quyền `CREATEROLE` và là thành viên role `pipeline`,
sau đó đổi ngay mật khẩu mặc định bằng lệnh `\password admin_svc` trong `psql`.

```powershell
psql "host=<host> dbname=gamepulse user=<admin-user>" -v ON_ERROR_STOP=1 -f infra/db/06_admin.sql
```

## 4. Tạo tài khoản Admin ban đầu

Không có tài khoản mặc định. Tạo bằng CLI (cần `DATABASE_URL_ADMIN_OWNER` trong `.env`), nhập mật khẩu khi
được hỏi (tối thiểu 12 ký tự, không hiển thị khi gõ):

```powershell
npm run admin -w services/admin -- create-user <username> admin
```

- Tạo user khác: thay `admin` bằng `viewer` hoặc `operator`.
- Chạy lại với cùng username: đổi mật khẩu/role và đăng xuất các phiên cũ.
- Khoá user: `npm run admin -w services/admin -- disable-user <username>`
- Nạp danh sách game từ `core.dim_game`: `npm run admin -w services/admin -- import-tracked`

| Role | Được làm |
|---|---|
| `viewer` | Xem trạng thái, dữ liệu, lịch sử pipeline, danh sách game |
| `operator` | Thêm: yêu cầu chạy lại pipeline lỗi |
| `admin` | Thêm: thêm/sửa/ngừng theo dõi game, xem audit log |

## 5. Khởi động Admin Backend và Admin UI

Mỗi lệnh một terminal. Mở http://localhost:5174/admin/

```powershell
npm run dev -w services/admin
```

```powershell
npm run dev -w admin-ui
```

**Production build:** API ra `services/admin/dist`, UI ra `admin-ui/dist` (Caddy phục vụ tại `/admin/`).

```powershell
npm run build -w services/admin
```

```powershell
npm run build -w admin-ui
```

```powershell
npm start -w services/admin
```

**Chạy thử không cần Docker** (database giả trong bộ nhớ, tắt là mất): thay lệnh backend bằng

```powershell
npm run demo -w services/admin
```

User `viewer`, `operator`, `admin`; mật khẩu là `TEST_PASSWORD` trong `tests/support/seed.ts`.

## 6. Chạy tests

Test tích hợp chạy đúng các file `infra/db/*.sql` trên PGlite (Postgres trong bộ nhớ), không cần Docker.

```powershell
npm test -w services/admin
```

```powershell
npm run typecheck -w services/admin
```

```powershell
npm run typecheck -w admin-ui
```

Sau khi đổi schema, sinh lại `src/db/types.generated.ts` (chạy trong `services/admin`):
`npx tsx tests/support/codegen.ts`

## 7. Chưa tích hợp hoàn toàn

| Chức năng | Hiện trạng | Cần ai làm |
|---|---|---|
| Retry pipeline | Chỉ ghi yêu cầu `pending`; **chưa có worker thực thi** | Pipeline |
| Tracked Games | Lưu trong `admin.tracked_game`; **collector chưa đọc** | Pipeline |
| Lịch sử pipeline, số liệu, trạng thái nguồn | Đọc `ops.*`, `core.*`, `marts.*`; rỗng cho tới khi pipeline/dbt ghi | Pipeline, dbt |
| Trạng thái Catalog / Analytics API | Báo `Down` cho tới khi hai service có `GET /health` | App, Data |

Chưa có: Dockerfile, `openapi.json`, CI. Chưa thử trên PostgreSQL thật và Caddy.

## Ngoại lệ so với quy tắc chung (đã được chấp nhận)

- Quy tắc "backend chỉ đọc": service này **có ghi**, nhưng chỉ vào schema `admin`. Không ghi được `core`, `marts`, `ops`.
- Service gọi `GET /health` của catalog và analytics để hiển thị trạng thái.

## Bảo mật – cần người phụ trách Security review

Đã có: mật khẩu scrypt; token phiên ngẫu nhiên, DB chỉ lưu sha256; cookie HttpOnly + SameSite=Strict
(+ Secure khi `NODE_ENV=production`); header chống CSRF; khoá 15 phút sau 5 lần sai (theo IP + username);
kiểm tra role ở backend; DB user quyền tối thiểu; audit log chỉ thêm.

Cần quyết định:

- Có giới hạn IP hoặc chỉ cho truy cập `/admin` qua SSM/SSH tunnel không?
- Giới hạn đăng nhập nằm trong bộ nhớ (mất khi khởi động lại), chưa chặn dò nhiều username từ 1 IP.
- `trust proxy = 1`: service chỉ được truy cập qua Caddy, không mở cổng 3003 ra ngoài.
- Chưa có MFA, chưa có màn hình quản lý user (dùng CLI).
