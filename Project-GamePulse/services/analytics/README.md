# analytics-service (Data)

Phục vụ trang Home, Analytics, Data Sources. Express 5 + TypeScript + Kysely + zod + pino.
**Chỉ đọc** database bằng user `analytics_ro` (schema `marts`, `ops`). Đường dẫn công khai `/api/analytics/*` (Caddy gỡ prefix).

## Lệnh

```powershell
npm install                                   # ở thư mục gốc Project-GamePulse (workspaces)
npm run dev -w services/analytics             # cổng 3002, đọc DATABASE_URL_ANALYTICS từ .env gốc
npm run test -w services/analytics            # unit + integration (integration tự bỏ qua nếu không có DB)
npm run openapi -w services/analytics         # sinh lại openapi.json
npm run db:types -w services/analytics        # sinh lại src/db/types.generated.ts (không sửa tay)
```

## Endpoint

| Endpoint | Đọc từ | Cache |
|---|---|---|
| `GET /health` | `select 1` | no-store |
| `GET /overview` | `game_summary`, `genre_daily_trends`, `top_discounts` | 5 phút |
| `GET /genres/trends?taxonomy&from&to&genre` | `genre_daily_trends` (mặc định 30 ngày, tối đa 366) | 5 phút |
| `GET /prices/distribution?taxonomy&genre` | `genre_price_stats`, `price_buckets` | 5 phút |
| `GET /discounts/top?limit&minDiscount` | `top_discounts` (limit ≤ 100) | 5 phút |
| `GET /platforms` | `platform_summary`, `store_price_gap` | 5 phút |
| `GET /sources/status` | `source_status`, `metric_catalog`, `ops.pipeline_run` (20 lần chạy gần nhất, không trả `error_sample`) | 60 giây |

Quy ước: JSON camelCase, thời gian ISO 8601 UTC, tiền `{ amount, currency }`, chỉ số thiếu dữ liệu → `null` + `insufficientData: true`.
Endpoint có giá trả `meta.attribution` = "Price data by IsThereAnyDeal" (giao diện phải hiển thị kèm link).
Lỗi: `{ "error": { "code", "message", "requestId" } }` (400 `VALIDATION_ERROR`, 404, 429 `RATE_LIMITED`, 500).
Đặc tả đầy đủ: `openapi.json`.

## Cấu trúc `src/`

`routes → controllers → services → repositories` (chỉ `repositories/` truy vấn DB). `services/mappers.ts` là hàm thuần để unit test.
