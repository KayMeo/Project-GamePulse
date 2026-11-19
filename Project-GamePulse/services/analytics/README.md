# analytics-service (Data)

Phục vụ trang Home, Analytics, Data Sources. Express + TypeScript + Kysely + zod. **Chỉ đọc** database bằng user `analytics_ro` (schema `marts`, `ops`).

## Cài dependency (lần đầu)

```bash
npm i -w services/analytics express kysely pg zod @asteasolutions/zod-to-openapi pino pino-http lru-cache
npm i -D -w services/analytics typescript tsx vitest kysely-codegen @types/express @types/pg @types/node
```

## Endpoint (Bước 8)

| Endpoint | Đọc từ |
|---|---|
| `GET /health` | – |
| `GET /overview` | nhiều marts |
| `GET /genres/trends` | `marts.genre_daily_trends` |
| `GET /prices/distribution` | `marts.genre_price_stats`, `marts.price_buckets` |
| `GET /discounts/top` | `marts.top_discounts` |
| `GET /platforms` | `marts.platform_summary`, `marts.store_price_gap` |
| `GET /correlations` | marts (nếu kịp – UC-06) |
| `GET /sources/status` | `marts.source_status`, `marts.metric_catalog`, `ops.*` |

Cấu trúc `src/` giống catalog-service. Cache trong bộ nhớ 5 phút cho các endpoint tổng hợp.

Cổng mặc định: `3002`. Sinh kiểu DB: `npm run db:types -w services/analytics`.
