# catalog-service (App)

Phục vụ trang Discovery, Game Detail, Compare. Express + TypeScript + Kysely + zod. **Chỉ đọc** database bằng user `catalog_ro` (schema `core`, `marts`).

## Cài dependency (lần đầu)

```bash
npm i -w services/catalog express kysely pg zod @asteasolutions/zod-to-openapi pino pino-http
npm i -D -w services/catalog typescript tsx vitest kysely-codegen @types/express @types/pg @types/node
```

## Endpoint (theo `docs/kien-truc-he-thong.md`, Bước 8)

| Endpoint | Đọc từ |
|---|---|
| `GET /health` | – |
| `GET /games` | `marts.game_summary` |
| `GET /games/:id` | `marts.game_summary`, `core.*` |
| `GET /games/:id/prices` | `marts.game_daily_price` |
| `GET /games/:id/players` | `core.fact_player_snapshot` / `marts.game_daily_players` |
| `GET /games/:id/reviews` | `core.fact_review_snapshot` |
| `GET /compare?ids=` | `marts.*` |
| `GET /genres` | `core.dim_genre` |
| `GET /search/suggest?q=` | `marts.game_summary` |

## Cấu trúc `src/`

| Thư mục | Vai trò |
|---|---|
| `config/` | `env.ts` – đọc và validate biến môi trường bằng zod |
| `db/` | `client.ts` (pool + Kysely, `CamelCasePlugin`), `types.generated.ts` (**không sửa tay**) |
| `routes/` | Khai báo route, gắn middleware validate |
| `controllers/` | Nhận request → gọi service → trả response |
| `services/` | Logic nghiệp vụ |
| `repositories/` | **Chỉ nơi này truy vấn database** |
| `schemas/` | zod schema cho query, params, response |
| `middleware/` | error handler, request id, logger, validate |
| `openapi/` | đăng ký schema, xuất `openapi.json` |

Cổng mặc định: `3001`. Sinh kiểu DB: `npm run db:types -w services/catalog`.
