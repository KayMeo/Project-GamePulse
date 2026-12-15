# Admin API

Public path: `/api/admin/*` (Caddy / Vite proxy gỡ prefix, service nghe ở gốc). JSON camelCase, thời gian ISO 8601 UTC.

## Quy ước

- Xác thực bằng cookie phiên `gp_admin` (HttpOnly, SameSite=Strict), đặt bởi `POST /auth/login`. Hết hạn sau `SESSION_TTL_HOURS` (mặc định 8 giờ, không tự gia hạn).
- Mọi request `POST` / `PATCH` phải có header `x-gamepulse-admin: 1`.
- Body là JSON, tối đa 10 KB.
- Phân trang: `?page=1&pageSize=20` (tối đa 100) → `meta: { page, pageSize, total }`.
- Lỗi: `{ "error": { "code", "message", "requestId" } }`.

## Endpoint

| Method & path | Role tối thiểu | Body / query | Trả về |
|---|---|---|---|
| `GET /health` | không cần đăng nhập | – | `{ status: "ok" }` |
| `POST /auth/login` | không cần đăng nhập | `{ username, password }` | `{ data: { username, role } }` + cookie |
| `POST /auth/logout` | không cần đăng nhập | – | `204` |
| `GET /auth/me` | viewer | – | `{ data: { username, role } }` |
| `GET /status/services` | viewer | – | `{ data: { services: [{ name, status, latencyMs, detail }], checkedAt } }` |
| `GET /status/data` | viewer | – | `{ data: { counts, martsDataAsOf, lastSuccessfulRunAt, sources } }` |
| `GET /pipeline/runs` | viewer | `status`, `flow`, `page`, `pageSize` | `{ data: [run + retryPending], flows, meta }` |
| `GET /pipeline/retries` | viewer | – | `{ data: [20 yêu cầu gần nhất] }` |
| `POST /pipeline/runs/:runId/retry` | operator | – | `202 { data: retryRequest }` |
| `GET /tracked-games` | viewer | `search` (tên hoặc app ID), `active=true\|false`, `page`, `pageSize` | `{ data: [game], meta }` |
| `POST /tracked-games` | admin | `{ steamAppid, name, trackingGroup }` | `201 { data: game }` |
| `PATCH /tracked-games/:appid` | admin | một hoặc nhiều: `name`, `trackingGroup`, `isActive` | `{ data: game }` |
| `GET /audit` | admin | `page`, `pageSize` | `{ data: [entry], meta }` |

`trackingGroup`: `top_reviews` hoặc `new_release`. `status` của run: `running`, `success`, `success_with_errors`, `failed`.

`counts`: `totalGames`, `activeGames`, `playerSnapshots`, `priceRecords`, `reviewSnapshots`, `missingPrice`, `missingReviews`, `missingPlayers` (không có snapshot trong 24 giờ), `missingGenres`, `notInMarts`.

## Mã lỗi

| HTTP | `code` | Khi nào |
|---|---|---|
| 400 | `VALIDATION_ERROR`, `BAD_REQUEST` | Tham số hoặc body sai |
| 401 | `UNAUTHENTICATED` | Chưa đăng nhập hoặc phiên hết hạn |
| 401 | `INVALID_CREDENTIALS` | Sai user/mật khẩu, hoặc user đã bị khoá |
| 403 | `FORBIDDEN` | Không đủ role |
| 403 | `CSRF_REJECTED` | Thiếu header `x-gamepulse-admin` |
| 404 | `RUN_NOT_FOUND`, `GAME_NOT_FOUND`, `NOT_FOUND` | Không tìm thấy |
| 409 | `RUN_NOT_FAILED` | Chỉ run `failed` được chạy lại |
| 409 | `RETRY_ALREADY_OPEN` | Run đang có yêu cầu `pending` / `running` |
| 409 | `GAME_EXISTS` | App ID đã có trong danh sách |
| 429 | `TOO_MANY_ATTEMPTS` | Sai mật khẩu 5 lần trong 15 phút |
| 500 | `INTERNAL` | Lỗi server (chi tiết nằm trong log theo `requestId`) |
