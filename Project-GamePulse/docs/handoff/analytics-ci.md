# Bàn giao cho App: đưa analytics-service vào CI/CD

Phần Data đã xong `services/analytics` (có `Dockerfile`, `openapi.json`, 25 test vitest) nhưng **không tự sửa CI/CD**: đây là phần của App,
và token của máy Data không có quyền `workflow` để push `.github/workflows`.
File `analytics-ci.patch` (cùng thư mục) là commit đã viết sẵn và đã kiểm tra cục bộ; App xem, sửa nếu cần rồi áp dụng.

## Cần sửa gì và vì sao

| File | Thay đổi | Vì sao |
|---|---|---|
| `docker-compose.prod.yml` | Thêm service `analytics` (image `gamepulse-analytics`, cổng 3002, `read_only`, `cap_drop: ALL`, healthcheck `/health`); `gateway` chờ `analytics` healthy | Caddy đã định tuyến `/api/analytics/*` → `analytics:3002`, admin đã gọi `ANALYTICS_HEALTH_URL`, nhưng compose chưa có service này (đang là dòng ghi chú "integrated later") |
| `.github/workflows/deploy.yml` | Bước build + push image `ghcr.io/<owner>/gamepulse-analytics:latest` | Compose kéo image này khi deploy |
| `.github/workflows/ci-services.yml` | Job `analytics`: `npm ci`, `npm audit --omit=dev --audit-level=high`, build, `vitest run tests/unit` | Giống job `catalog`; test integration cần Postgres nên không chạy trên CI (tự bỏ qua khi không có DB) |
| `.env.prod.example` | `DATABASE_URL_ANALYTICS` (user `analytics_ro`), `ANALYTICS_PORT=3002` | Biến bắt buộc của service (`src/config/env.ts`) |

Biến tuỳ chọn của service (có mặc định): `CORS_ORIGIN`, `RATE_LIMIT_MAX` (120), `LOG_LEVEL` (info), `CACHE_TTL_SECONDS` (300), `DB_POOL_MAX` (10).

## Áp dụng

```powershell
# từ thư mục gốc repo (chứa .github/), trên nhánh của App
git am Project-GamePulse/docs/handoff/analytics-ci.patch
```

Đã kiểm tra trên máy Data: `npm run build`, `npm audit` (0 lỗ hổng), `vitest` 25/25. **Chưa kiểm tra** `docker build` (máy Data không có Docker) và chưa chạy workflow trên GitHub.
Trên RDS cần user `analytics_ro` có quyền đọc `marts` và `ops` (đã có trong `infra/db/05_roles_grants.sql`).
