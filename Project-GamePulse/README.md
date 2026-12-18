# GamePulse – Game Data Intelligence & Analytics Platform

Nền tảng tổng hợp dữ liệu game PC từ nhiều nguồn (Steam, IsThereAnyDeal, IGDB, SteamSpy), giúp hiểu thị trường game qua **giá, lượng người chơi và đánh giá** theo từng game, thể loại và thời gian.

Dự án thực tập – nhóm 2 người – 20/11/2026 → 19/12/2026.

## Kiến trúc

Xem [`docs/kien-truc-he-thong.md`](docs/kien-truc-he-thong.md).

```
Nguồn → pipeline (Python, Prefect) → S3 raw → PostgreSQL (raw → staging → core → marts, dbt)
                                                         │ chỉ đọc
Trình duyệt → Caddy gateway → /api/catalog/*   → services/catalog   (Express)
                            → /api/analytics/* → services/analytics (Express)
                            → /                → frontend (Vue 3 SPA)
```

## Cấu trúc repo

| Thư mục | Nội dung | Phụ trách |
|---|---|---|
| `pipeline/` | Thu thập dữ liệu (Python) + flow Prefect | Data |
| `dbt/` | Biến đổi dữ liệu, test, seed | Data |
| `services/analytics/` | analytics-service (Express + TypeScript) | Data |
| `services/catalog/` | catalog-service (Express + TypeScript) | App |
| `frontend/` | Vue 3 + Vite + TypeScript + ECharts | App |
| `gateway/` | Caddyfile (dev, prod) | App |
| `infra/` | SQL schema/quyền, script, runbook hạ tầng | Cả hai |
| `docs/` | Tài liệu kiến trúc, quyết định | Cả hai |
| `.github/workflows/` | CI/CD | App |

## Bắt đầu (local)

```bash
cp .env.example .env                       # điền API key khi cần
docker compose -f docker-compose.dev.yml up -d   # Postgres 16 + schema + user
npm install                                # cài dependency cho services/* và frontend
```

Kết nối database local: xem `infra/db/README.md`.

## Admin Dashboard

`services/admin` (API) + `admin-ui` (Vue). Cài đặt, cấu hình, migration, tạo tài khoản, chạy và test: xem [`services/admin/README.md`](services/admin/README.md).

## Quy tắc chung

1. **Không import chéo** giữa `services/catalog` và `services/analytics`. Chỉ dùng chung cấu hình (`tsconfig.base.json`, Prettier).
2. **Bảng `marts` là hợp đồng** giữa Data và App. Đổi tên/xoá/đổi kiểu cột phải báo trước.
3. **Backend chỉ đọc database**, không ghi. Chỉ pipeline/dbt được ghi. Ngoại lệ đã duyệt: `services/admin` ghi vào schema `admin` (xem `services/admin/README.md`).
4. **Không commit `.env`** hay bất kỳ secret nào.
5. **Không chi tiền thật**: chỉ dùng dịch vụ miễn phí và AWS credit.

## Nguồn dữ liệu và ghi công

Dữ liệu từ Steam, IsThereAnyDeal, IGDB (Twitch) và SteamSpy. Số liệu của SteamSpy là **ước tính**. Dự án phi thương mại.
