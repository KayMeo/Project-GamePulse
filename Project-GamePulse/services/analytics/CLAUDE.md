# services/analytics/ – hướng dẫn cho Claude Code

Đặc tả: `docs/data-plan.md` (mục 5), quy ước API trong `CLAUDE.md` ở thư mục gốc.

- Express + TypeScript (ESM), Kysely + `CamelCasePlugin`, zod (validate + OpenAPI qua `@asteasolutions/zod-to-openapi`), pino.
- Luồng: `routes → controllers → services → repositories`. **Chỉ `repositories/` truy vấn DB.**
- DB user `analytics_ro` (`DATABASE_URL_ANALYTICS`), chỉ đọc `marts` và `ops`. Không viết INSERT/UPDATE/DELETE.
- `src/db/types.generated.ts` sinh bằng `npm run db:types` – không sửa tay.
- Không import gì từ `services/catalog`.
- Response: camelCase, `meta.dataAsOf`, tiền `{amount, currency}`; chỉ số chưa đủ dữ liệu → `null` + `insufficientData: true`.
- Lỗi: `{ error: { code, message, requestId } }`; `GET /health` trả trạng thái DB.
- Cache trong bộ nhớ 5 phút cho endpoint tổng hợp; header `Cache-Control: public, max-age=300`.
- Cổng `ANALYTICS_PORT` (mặc định 3002). Test bằng vitest với Postgres local.
