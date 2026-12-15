# Kiến trúc hệ thống – GamePulse (Game Data Intelligence & Analytics Platform)

> Phiên bản: v3.1 · Cập nhật: 19/11/2026 · Trạng thái: **đã duyệt** (trừ các mục ghi "chưa chốt")
> v3.1: thêm mục 13 – cấu trúc repo đã chốt. v3.3: nguyên tắc không chi tiền thật; subdomain miễn phí + Elastic IP (mục 10).
> Tài liệu dành cho cả nhóm. Phần đánh dấu 🔗 là **hợp đồng giữa phần Data và phần App** – thay đổi phải báo cho người còn lại.

---

## 1. Tổng quan

Nền tảng tổng hợp dữ liệu game PC từ nhiều nguồn, giúp người dùng hiểu thị trường game qua **giá, lượng người chơi và đánh giá**, theo từng game, theo thể loại và theo thời gian.

- **Người dùng chính:** indie dev / người phân tích thị trường game. **Phụ:** game thủ PC.
- **Phạm vi:** ~1.000 game Steam (≈800 game nhiều review nhất + ≈200 game mới trong 12 tháng), danh sách cố định từ đầu.
- **Giá:** vùng Mỹ (USD); schema hỗ trợ thêm vùng khác sau.
- **Thời hạn:** 1 tháng · **Hạ tầng:** AWS · **Mục đích:** dự án thực tập + portfolio.

### Website MVP (5 trang + 1 trang phụ)

| Trang | Service phục vụ |
|---|---|
| Home Dashboard | analytics-service |
| Discovery / Search | catalog-service |
| Game Detail (tab Giá, Người chơi, Đánh giá) | catalog-service |
| Compare (2–4 game) | catalog-service |
| Analytics (tab Thể loại, Nền tảng, Giá & Giảm giá) | analytics-service |
| Data Sources (nguồn, ghi công, thời điểm cập nhật) | analytics-service |

---

## 2. Phân công

| Thành viên | Phụ trách |
|---|---|
| **Data** | Pipeline thu thập (Python, Prefect), S3, dbt, schema database, chất lượng dữ liệu, **analytics-service** |
| **App** | **catalog-service**, frontend Vue, API gateway (Caddy), CI/CD, triển khai EC2 |

---

## 3. Sơ đồ kiến trúc

```mermaid
flowchart TB
    SRC["Nguồn dữ liệu<br/>Steam · ITAD · IGDB · SteamSpy"]

    subgraph DATA["Phần Data – Python"]
        COL["Collectors + Prefect<br/>lịch chạy, rate limit, retry"]
        DBT["dbt<br/>biến đổi, test, SCD2"]
    end

    S3[("S3<br/>raw JSON + bản dump dev")]
    RDS[("RDS PostgreSQL<br/>raw → staging → core → marts · ops")]

    subgraph APP["Phần App – Node / Vue"]
        CAT["catalog-service<br/>Express"]
        ANA["analytics-service<br/>Express"]
        GW["API gateway<br/>Caddy"]
        FE["Vue 3 SPA + ECharts"]
    end

    MON["CloudWatch + SNS + Budgets"]
    LOCAL[("Postgres local<br/>môi trường dev")]

    SRC --> COL --> S3 --> RDS
    DBT <--> RDS
    RDS -- chỉ đọc --> CAT
    RDS -- chỉ đọc --> ANA
    FE --> GW
    GW -- /api/catalog/* --> CAT
    GW -- /api/analytics/* --> ANA
    S3 -. bản dump .-> LOCAL
```

**Nguyên tắc cốt lõi:** phần Data (Python) và phần App (Node) **không gọi nhau, không dùng chung code**. Chúng chỉ gặp nhau ở **schema database** – pipeline ghi, backend đọc.

---

## 4. Công nghệ

| Thành phần | Công nghệ | Lý do |
|---|---|---|
| Thu thập | Python 3.12 + httpx | Hệ sinh thái data; chung ngôn ngữ với dbt/Prefect |
| Điều phối | Prefect (dự phòng: cron) | Retry, lịch chạy, giao diện lịch sử chạy |
| Lưu bản gốc | S3 | Chạy lại pipeline mà không gọi lại API |
| Database | PostgreSQL 16 – RDS (prod), Docker (local) | Đủ cho quy mô vài triệu dòng |
| Biến đổi | dbt-core | Lineage, test, docs tự sinh |
| Backend | Node.js LTS + TypeScript + Express | Nhóm đã quen |
| Truy cập DB | Kysely (trên driver `pg`) + `kysely-codegen` | Gần như SQL, có kiểu TS sinh từ DB; không quản lý migration nên không xung đột với dbt |
| Validate + tài liệu API | zod + `@asteasolutions/zod-to-openapi` | 1 schema cho cả validate và OpenAPI |
| Log | pino (JSON) | Thống nhất định dạng log với phần Python |
| Frontend | Vue 3 + Vite + TypeScript + Vue Router + Pinia | Nhóm đã quen; SPA đủ dùng |
| Biểu đồ | Apache ECharts qua `vue-echarts` | Time series dài, zoom |
| Gateway | Caddy | Định tuyến + HTTPS tự động + file tĩnh |
| Đóng gói | Docker + docker compose | 1 máy là đủ |
| CI/CD | GitHub Actions | Lint, test, `dbt build`, build image |

**Không dùng:** ORM (Prisma/TypeORM – muốn tự quản lý schema, xung đột với dbt), Kubernetes/ECS, Terraform (để sau MVP).

---

## 5. Microservice – phạm vi và đánh đổi

Mỗi service: **container riêng, Dockerfile riêng, cấu hình riêng, DB user riêng**, chỉ giao tiếp qua gateway, không gọi chéo nhau trong MVP.

**Đánh đổi có chủ đích:** các service **dùng chung 1 database ở chế độ chỉ đọc**, thay vì mỗi service một database. Lý do: dữ liệu do một pipeline duy nhất sinh ra, quy mô nhỏ, thời gian 1 tháng. Ghi rõ điểm này trong báo cáo.

### 5.1 catalog-service (App)

| Endpoint dự kiến | Trang |
|---|---|
| `GET /games` (tìm kiếm, lọc, sắp xếp, phân trang) | Discovery |
| `GET /games/:id` | Game Detail |
| `GET /games/:id/prices` | Game Detail – tab Giá |
| `GET /games/:id/players` | Game Detail – tab Người chơi |
| `GET /games/:id/reviews` | Game Detail – tab Đánh giá |
| `GET /compare?ids=` | Compare |

Đọc từ: `core.*`, `marts.game_summary`, `marts.game_daily_price`, `marts.game_daily_players`.

### 5.2 analytics-service (Data)

| Endpoint dự kiến | Trang |
|---|---|
| `GET /overview` | Home Dashboard |
| `GET /genres/trends` | Analytics – Thể loại |
| `GET /prices/distribution` | Analytics – Giá & Giảm giá |
| `GET /discounts/top` | Home, Analytics |
| `GET /platforms` | Analytics – Nền tảng |
| `GET /sources/status` | Data Sources |

Đọc từ: `marts.*`, `ops.*`.

> Danh sách endpoint chi tiết (tham số, response) sẽ chốt ở Bước 8.

### 5.3 Cấu trúc thư mục bên trong mỗi service (giống nhau)

```
src/
  routes/        – khai báo route, gắn middleware validate
  controllers/   – nhận request, gọi service, trả response
  services/      – logic nghiệp vụ
  repositories/  – truy vấn DB bằng Kysely (CHỈ nơi này chạm DB)
  schemas/       – zod schema (nguồn sinh OpenAPI)
  db/            – pool kết nối + kiểu sinh từ kysely-codegen
  middleware/    – error handler, request id, logger
  app.ts / server.ts
```

Mỗi service bắt buộc có `GET /health`.

---

## 6. API gateway (Caddy)

| Path | Chuyển tới |
|---|---|
| `/api/catalog/*` | catalog-service (gỡ prefix) |
| `/api/analytics/*` | analytics-service (gỡ prefix) |
| `/` | File tĩnh Vue SPA (fallback về `index.html`) |

Thêm: HTTPS tự động, gzip, header bảo mật, CORS tập trung, health check. Không viết gateway bằng code.

---

## 7. Database 🔗

### 7.1 Schema và quyền

| Schema | Ai ghi | Ai đọc | Nội dung |
|---|---|---|---|
| `raw` | Loader Python | dbt | Response gốc (JSONB) |
| `staging` | dbt | dbt | Đã ép kiểu, làm sạch |
| `core` | dbt | dbt, `catalog_ro` | Thực thể hợp nhất + lịch sử |
| `marts` | dbt | `catalog_ro`, `analytics_ro` | Bảng tổng hợp cho API |
| `ops` | Pipeline | `analytics_ro` | Lịch sử chạy, kết quả kiểm tra chất lượng |

**Ngoại lệ đã duyệt (Admin Dashboard):** schema `admin` do `services/admin` ghi bằng user `admin_svc` (chỉ đọc `core`, `marts`, `ops`); `pipeline` đọc `admin.tracked_game` và cập nhật `admin.retry_request`.

**Với các schema dữ liệu, chỉ user `pipeline` được ghi.** `catalog_ro` và `analytics_ro` chỉ có quyền `SELECT`. Nếu sau này service cần ghi (vd. wishlist) → tạo schema riêng cho service đó.

### 7.2 Quy ước

| Quy ước | Nội dung |
|---|---|
| Tên | `snake_case`; `dim_` (dimension), `fact_` (sự kiện), `bridge_` (nhiều-nhiều) |
| Khoá | `game_id` bigint là khoá chính; `steam_appid` unique |
| Thời gian | `timestamptz`, luôn UTC |
| Tiền | `numeric(10,2)` + cột `currency`. **Không float** |
| Truy vết | Mọi bảng core có `_source`, `_loaded_at`, `_run_id` |
| Nguồn gốc chỉ số | Mỗi chỉ số trong marts gắn nhãn `provided` / `derived` / `estimated` |

### 7.3 Bảng chính trong `core`

```mermaid
erDiagram
  dim_game ||--o{ game_source_map : "mapped by"
  dim_game ||--o{ bridge_game_genre : has
  dim_genre ||--o{ bridge_game_genre : groups
  dim_game ||--o{ bridge_game_company : has
  dim_company ||--o{ bridge_game_company : makes
  dim_game ||--o{ bridge_game_platform : runs_on
  dim_platform ||--o{ bridge_game_platform : hosts
  dim_game ||--o{ fact_price_history : priced
  dim_store ||--o{ fact_price_history : sells
  dim_game ||--o{ fact_player_snapshot : played
  dim_game ||--o{ fact_review_snapshot : reviewed
  dim_game ||--o{ fact_critic_score : scored
  dim_game {
    bigint game_id PK
    int steam_appid UK
    text name
    date release_date
    text tracking_group
    date tracked_since
  }
  fact_price_history {
    bigint game_id FK
    bigint store_id FK
    text country_code
    numeric price
    smallint discount_pct
    timestamptz valid_from
    timestamptz valid_to
    boolean is_current
  }
  fact_player_snapshot {
    bigint game_id FK
    timestamptz observed_at
    int player_count
  }
  fact_review_snapshot {
    bigint game_id FK
    date snapshot_date
    int total_positive
    int total_negative
    smallint review_score
  }
```

| Bảng | Hạt (1 dòng = ?) | Ghi chú |
|---|---|---|
| `dim_game` | 1 game | `tracking_group`: `top_reviews` / `new_release` |
| `game_source_map` | 1 ID nguồn ngoài | Cách ghép (`id_link`/`lookup`/`fuzzy_name`/`manual`) + độ tin cậy |
| `dim_genre` | 1 thể loại | **Giữ riêng** hệ phân loại Steam và IGDB (cột `taxonomy`) |
| `fact_player_snapshot` | 1 game × 1 giờ | Lỗi khi lấy → **không có dòng** (không ghi 0, không nội suy) |
| `fact_price_history` | 1 khoảng giá không đổi | **SCD Type 2**: `valid_to` null = giá hiện tại |
| `fact_review_snapshot` | 1 game × 1 ngày | Số liệu Steam cung cấp |
| `fact_critic_score` | 1 game × nguồn × ngày | Phụ thuộc kết quả spike |
| `fact_owner_estimate` | 1 game × 1 tuần | Luôn gắn nhãn **ước tính** |

### 7.4 Bảng `marts` dự kiến (cột chi tiết chốt ở Bước 9)

| Bảng | Service đọc | Mục đích |
|---|---|---|
| `game_summary` | catalog | 1 dòng/game: thông tin, giá hiện tại, giá thấp nhất, người chơi 24h/7d, điểm review |
| `game_daily_price` | catalog | Giá trải theo ngày (vẽ biểu đồ, không cần query khoảng thời gian) |
| `game_daily_players` | catalog, analytics | Trung bình và đỉnh người chơi theo ngày |
| `genre_daily_trends` | analytics | Người chơi theo thể loại theo ngày, tăng trưởng 7 ngày |
| `price_distribution_by_genre` | analytics | Phân bố giá và giảm giá theo thể loại |
| `top_discounts` | analytics | Giảm sâu nhất, giá thấp nhất lịch sử |
| `platform_summary` | analytics | Độ phủ OS/console, so sánh giá giữa store |
| `source_status` | analytics | Trạng thái, thời điểm cập nhật từng nguồn |

---

## 8. Hợp đồng giữa phần Data và phần App 🔗

1. **Bảng `marts` là hợp đồng.** Mỗi cột có mô tả và test trong dbt (`schema.yml`).
   - **Thêm cột:** thoải mái.
   - **Đổi tên / xoá cột / đổi kiểu:** là thay đổi phá vỡ → phải báo trước và cập nhật cùng lúc ở backend.
2. **Kiểu TypeScript sinh tự động** bằng `kysely-codegen` từ DB local, chạy lại sau mỗi lần `dbt build`. Cột đổi → TypeScript báo lỗi lúc biên dịch.
3. **OpenAPI** sinh từ zod cho mỗi service; frontend sinh kiểu/client từ đó.
4. **Dữ liệu mẫu chung** (bản dump nhỏ của `core` + `marts`) có từ ngày đầu để mỗi người làm độc lập.
5. Không sửa tay schema trên RDS. Mọi thay đổi đi qua dbt (phần data) hoặc migration có review.

---

## 9. Môi trường

| Môi trường | Database | Dữ liệu | Ai dùng |
|---|---|---|---|
| **Local** | Postgres trong Docker | Dữ liệu mẫu hoặc bản dump từ prod | Từng thành viên |
| **Production** | RDS (**không public**) | Dữ liệu thật, collector ghi 24/7 | EC2 |

- **Không dev trực tiếp trên RDS:** rủi ro xoá mất lịch sử không lấy lại được; phải mở RDS ra internet; truy vấn từ VN sang us-east-1 chậm.
- **Lấy dữ liệu thật về máy:** pipeline xuất `pg_dump` (`core` + `marts`) lên S3 lúc 05:00 UTC hằng ngày → tải về và restore.
- **Tài khoản AWS:** 1 tài khoản chính chứa toàn bộ tài nguyên, cấp IAM user cho thành viên còn lại. Tài khoản thứ 2 để dự phòng khi hết credit / hết hạn Free plan.

---

## 10. Hạ tầng AWS

| Dịch vụ | Cấu hình | Vai trò |
|---|---|---|
| EC2 | 1 máy 2 GB RAM, Ubuntu, Docker Compose | Caddy, 2 service Node, Prefect, collectors |
| RDS PostgreSQL | db.t4g.micro, Single-AZ, 20 GB | Database production |
| S3 | 1 bucket (`raw/`, `dumps/`) | Bản gốc + bản dump cho dev |
| CloudWatch + SNS | Log, alarm, email | Giám sát, cảnh báo |
| IAM | Role cho EC2, user cho thành viên | Bảo mật, không dùng access key cứng trên server |
| AWS Budgets | Cảnh báo 50% / 80% | Kiểm soát chi phí |
| Elastic IP | 1 địa chỉ gắn với EC2 | IP cố định, subdomain không bị trỏ sai khi khởi động lại máy |

- **Nguyên tắc chi phí: không chi tiền thật.** Mọi chi phí phải nằm trong AWS credit. Không mua tên miền, không dùng dịch vụ trả phí bên ngoài.
- **Tên miền:** dùng **subdomain miễn phí** (vd. DuckDNS) trỏ về Elastic IP; Caddy tự cấp HTTPS (Let's Encrypt). Không dùng Route 53 (cần tên miền riêng; phí đăng ký tên miền không trả được bằng credit). Cần thử khi triển khai.
- **Region:** `us-east-1` (rẻ nhất; IP ở Mỹ phù hợp với giá vùng US).
- **Chi phí ước tính:** ~$32–36/tháng → $100 credit đủ ~3 tháng. *(Ước tính – cần kiểm tra bằng AWS Pricing Calculator.)*
- **Đã xác minh:** tài khoản AWS mới nhận $100 credit khi đăng ký, tối đa thêm $100; Free plan hết hạn sau 6 tháng hoặc khi hết credit; EC2 và RDS trừ vào credit.
- **Chưa xác minh:** Free plan có cho phép loại máy 2 GB RAM không. Nếu không → bỏ Prefect server, dùng cron.

### Phân bổ RAM ước tính trên EC2 (2 GB)

| Thành phần | RAM |
|---|---|
| OS + Docker | ~300 MB |
| Prefect server + worker | ~300–400 MB |
| 2 service Node | ~200–300 MB |
| Caddy | ~30 MB |
| Collector đang chạy | ~100–200 MB |
| Swap 2 GB | Dự phòng |

---

## 11. Pipeline dữ liệu (tóm tắt – để phần App biết dữ liệu mới đến lúc nào)

| Tần suất (UTC) | Việc | Dữ liệu mới có ở marts |
|---|---|---|
| Mỗi giờ (:05) | Lấy số người chơi | ~:20 mỗi giờ |
| Hằng ngày (01:00–02:00) | Giá Steam, review, giá ITAD | ~04:10 sau `dbt build` |
| Hằng ngày (05:00) | Xuất bản dump dev lên S3 | – |
| Hằng tuần (Chủ nhật) | IGDB metadata, SteamSpy tag | Sau `dbt build` ngày hôm đó |

- **Lịch sử giá:** backfill từ ITAD (có lịch sử dài ngay từ đầu). Bảng giá được **dựng lại mỗi ngày** từ toàn bộ lần quan sát (kỹ thuật "gaps and islands"), không dùng dbt snapshot.
- **Lịch sử người chơi:** chỉ có từ ngày collector bắt đầu chạy – không lấy lại được quá khứ.
- **Nguồn dữ liệu:** Steam (lõi), IsThereAnyDeal (giá đa store + lịch sử giá), IGDB (metadata đa nền tảng), SteamSpy (chỉ tag). Không dùng Metacritic, OpenCritic, Epic trực tiếp.

---

## 12. Giám sát, log, bảo mật

| Hạng mục | Quy ước |
|---|---|
| Log | JSON ở cả Python và Node, các trường chung: `service`, `level`, `msg`, `request_id` (Node) / `run_id` (Python) |
| Health | Mỗi service có `GET /health`; Caddy kiểm tra health |
| Chất lượng dữ liệu | dbt tests, freshness, kiểm tra bất thường → `ops.data_quality_result`, hiển thị trên trang Data Sources |
| Cảnh báo | Prefect (flow lỗi), CloudWatch + SNS (EC2, ổ đĩa, mất log), Budgets |
| Secrets | `.env` không commit (hoặc SSM Parameter Store) |
| Mạng | RDS không public; chỉ mở 80/443; SSH giới hạn IP hoặc dùng SSM Session Manager |

---

## 13. Cấu trúc repo (đã chốt) 🔗

Monorepo: 1 repo chung, mỗi service một thư mục với `package.json`, Dockerfile, `.env`, DB user riêng → build và deploy độc lập. Nhãn **[Data]** / **[App]** cho biết ai phụ trách.

### 13.1 Tổng thể

```
Project-GamePulse/
├── README.md
├── CLAUDE.md                     # hướng dẫn cho Claude Code
├── docker-compose.yml            # chạy toàn bộ hệ thống (giống production)
├── docker-compose.dev.yml        # dev: Postgres local + hot reload
├── .env.example                  # KHÔNG commit .env
├── package.json                  # npm workspaces: services/*, frontend
├── tsconfig.base.json            # cấu hình TS dùng chung (chỉ cấu hình)
├── .eslintrc.cjs / .prettierrc
├── .github/workflows/            # [App] ci-pipeline, ci-services, ci-frontend, deploy
├── docs/                         # kiến trúc, schema, pipeline, runbook
├── pipeline/                     # [Data] Python: thu thập + Prefect
├── dbt/                          # [Data] biến đổi dữ liệu
├── services/
│   ├── catalog/                  # [App] catalog-service (Express)
│   └── analytics/                # [Data] analytics-service (Express)
├── frontend/                     # [App] Vue 3 SPA
├── gateway/                      # [App] Caddyfile, Caddyfile.dev
└── infra/                        # SQL phân quyền, script, runbook hạ tầng
```

### 13.2 Backend (catalog và analytics giống nhau)

```
services/catalog/
├── Dockerfile
├── package.json
├── tsconfig.json                 # extends ../../tsconfig.base.json
├── .env.example                  # PORT, DATABASE_URL (catalog_ro), LOG_LEVEL
├── openapi.json                  # sinh từ zod, frontend đọc file này
├── src/
│   ├── server.ts
│   ├── app.ts
│   ├── config/env.ts             # validate biến môi trường bằng zod
│   ├── db/
│   │   ├── client.ts             # pool pg + Kysely
│   │   └── types.generated.ts    # kysely-codegen, KHÔNG sửa tay
│   ├── routes/                   # health, games, compare
│   ├── controllers/
│   ├── services/
│   ├── repositories/             # CHỈ nơi này chạm database
│   ├── schemas/                  # zod: query, params, response
│   ├── middleware/               # error-handler, request-id, logger (pino), validate
│   └── openapi/                  # registry.ts, generate.ts
└── tests/
    ├── unit/
    └── integration/              # Postgres local + dữ liệu mẫu
```

analytics-service: cùng cấu trúc, file nghiệp vụ là `overview`, `genres`, `prices`, `discounts`, `platforms`, `sources`.

### 13.3 Frontend

```
frontend/
├── Dockerfile                    # build file tĩnh → Caddy phục vụ
├── index.html / vite.config.ts   # dev proxy /api → gateway local
├── package.json / tsconfig.json
├── src/
│   ├── main.ts / App.vue
│   ├── router/index.ts           # 6 route
│   ├── api/
│   │   ├── http.ts
│   │   ├── catalog.api.ts
│   │   ├── analytics.api.ts
│   │   └── generated/            # kiểu TS sinh từ openapi.json
│   ├── stores/                   # Pinia: filters, compare
│   ├── pages/                    # Home, Discovery, GameDetail, Compare, Analytics, DataSources
│   ├── components/
│   │   ├── layout/               # Header, Sidebar, Footer (ghi công nguồn)
│   │   ├── charts/               # BaseChart + các biểu đồ cụ thể
│   │   ├── game/                 # GameCard, GameTable, FilterPanel, ReviewSummary
│   │   └── common/               # MetricSourceBadge, Loading/Empty/ErrorState
│   ├── composables/              # useGames, useAsyncData, usePagination
│   ├── utils/                    # định dạng tiền, số, ngày
│   └── assets/styles/
└── tests/
```

`MetricSourceBadge` hiển thị nhãn **nguồn cung cấp / tự tính / ước tính** cạnh mỗi chỉ số.

### 13.4 Data, gateway, infra

```
pipeline/
├── Dockerfile / pyproject.toml
├── src/gamepulse_pipeline/
│   ├── collectors/               # base.py, steam_*.py, itad.py, igdb.py, steamspy.py
│   ├── storage/                  # s3_writer.py, raw_loader.py
│   ├── ops/                      # run_tracker.py
│   ├── flows/                    # flow Prefect
│   └── config/sources.yaml
└── tests/

dbt/
├── dbt_project.yml / profiles.yml.example
├── models/staging/ intermediate/ core/ marts/
├── seeds/                        # tracked_games.csv, manual_game_mapping.csv
├── macros/
└── tests/

gateway/
├── Caddyfile                     # production
└── Caddyfile.dev                 # local

infra/
├── db/01_schemas.sql             # 5 schema
├── db/02_roles.sql               # pipeline, catalog_ro, analytics_ro + quyền
├── scripts/restore_dev_dump.sh   # S3 → Postgres local
├── scripts/gen_db_types.sh       # kysely-codegen cho 2 service
└── runbook/                      # dựng EC2, RDS, S3, IAM từng bước
```

### 13.5 Quy tắc microservice trong monorepo

1. **Không import chéo** giữa `services/catalog` và `services/analytics`. Chỉ dùng chung cấu hình (`tsconfig.base.json`, ESLint), không dùng chung code nghiệp vụ.
2. **Mỗi service tự chủ:** `package.json`, Dockerfile, `.env`, DB user riêng.
3. **CI theo thư mục:** sửa thư mục nào chỉ chạy CI của thư mục đó.

---

## 14. Việc chưa chốt

| Nội dung | Chốt ở |
|---|---|
| Endpoint chi tiết (tham số, response) của 2 service | Bước 8 |
| Vue SPA phục vụ qua Caddy hay S3 + CloudFront | Bước 8 |
| Cột chi tiết của từng bảng marts, định nghĩa chỉ số | Bước 9 |
| Lộ trình theo tuần, spike 1–2 ngày đầu | Bước 10 |
| Quy trình Git, CLAUDE.md | Bước 12 |

### Giả định cần xác minh trong spike (ngày 1–2)

- Free plan cho phép EC2 2 GB RAM.
- Ngưỡng review và cách lấy danh sách ứng viên để chọn 1.000 game.
- Steam `appdetails` có trường Metacritic; IGDB có điểm tổng hợp và ánh xạ Steam appid.
- ITAD có giá Epic; lịch sử giá ITAD kéo dài bao xa.
- Rate limit thực tế của API review Steam.
- Steam có trả giá theo IP server khi đã truyền `cc=us`.
