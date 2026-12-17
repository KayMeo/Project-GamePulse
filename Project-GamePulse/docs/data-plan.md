# Kế hoạch triển khai phần Data – GamePulse

> Dành cho thành viên Data và Claude Code. Đọc file này + `CLAUDE.md` là đủ ngữ cảnh để bắt đầu; không cần đọc lịch sử chat.
> Phạm vi: `pipeline/`, `dbt/`, `services/analytics/`. Phần App (catalog-service, frontend, gateway, AWS) do thành viên App làm và gộp sau.

## 0. Trạng thái repo (kiểm tra ngày 17/12/2026)

- Toàn bộ code nằm trong thư mục lồng `Project-GamePulse/` của repo. **Giữ nguyên cấu trúc này** – cả nhóm đang dùng. Mở Claude Code tại thư mục lồng này.
- Nhánh `integration` đã có phần App: catalog-service + frontend (Discovery, Game Detail, Compare), **admin service + admin-ui** (mới, ngoài kế hoạch ban đầu), Docker prod, CI/CD, IAM.
- Phần Data (`pipeline/`, `dbt/`, `services/analytics/`) **chưa có code**.
- Làm việc trên nhánh `feature/data` tạo từ `integration`; xong mỗi phiên thì push, mở PR vào `integration`.

## 0.1 Hợp đồng với Admin (đã có trên `integration`)

Đọc `infra/db/06_admin.sql` và `services/admin/DB_CONTRACT.md`. Tóm tắt:

| Bảng | Pipeline được | Ghi chú |
|---|---|---|
| `admin.tracked_game` | Chỉ đọc | Danh sách game do Admin Dashboard quản lý (`is_active = false` = ngừng thu thập, không xoá lịch sử) |
| `admin.retry_request` | Đọc + cập nhật `status`, `started_at`, `finished_at`, `new_run_id`, `message` | Admin bấm "chạy lại" một run lỗi → pipeline worker nhận và chạy lại |

Quy ước đã chốt cho phần Data:
1. **Nguồn danh sách game:** Phiên 1 tạo `dbt/seeds/tracked_games.csv` (lần đầu) → dbt dựng `core.dim_game` → Admin nạp vào `admin.tracked_game` bằng CLI `import-tracked`. Từ đó **collector đọc `admin.tracked_game WHERE is_active`**; nếu bảng rỗng thì dùng seed CSV. dbt lấy `is_active` từ `admin.tracked_game` khi có.
2. **Retry worker** (Phiên 3): poll `admin.retry_request` theo đúng câu SQL trong `DB_CONTRACT.md` (`FOR UPDATE SKIP LOCKED`), chỉ chạy flow trong danh sách cho phép, khi khởi động đánh dấu `failed` các yêu cầu `running` bị bỏ dở, `message` không chứa secret.
3. `docker-compose.dev.yml` tự chạy mọi file trong `infra/db/` (gồm `06_admin.sql`) khi tạo database local lần đầu.
4. `services/analytics` chưa có `server.ts`/`Dockerfile` nên chưa nằm trong `docker-compose.prod.yml` và `deploy.yml` – bổ sung ở Phiên 3 theo mẫu của `services/catalog`.

## 1. Chế độ chạy hiện tại: local-first

AWS chưa dựng. Vì lịch sử người chơi **không lấy lại được**, collector phải chạy **ngay trên máy local**:

| Thành phần | Bây giờ (local) | Sau này (AWS) |
|---|---|---|
| Database | Postgres 16 trong Docker (`docker-compose.dev.yml`) | RDS |
| Lưu bản gốc response | Thư mục `data/raw/` (đã có trong `.gitignore`), **cùng cấu trúc key với S3** | S3 bucket |
| Lập lịch | Script scheduler đơn giản chạy liên tục (vd. APScheduler) | Prefect trên EC2 |

Chuyển đổi bằng biến môi trường, không sửa code:

```
RAW_STORAGE=local          # local | s3
LOCAL_RAW_DIR=./data/raw
S3_BUCKET=                 # dùng khi RAW_STORAGE=s3
```

**Máy phải bật** khi collector chạy. Khi chuyển lên AWS: `pg_dump` dữ liệu local → restore vào RDS, đồng bộ `data/raw/` lên S3.

## 2. Sự thật về nguồn dữ liệu (đã nghiên cứu ngày 18/11/2026)

`[XM]` = đã xác minh từ tài liệu chính thức · `[CĐ]` = nguồn cộng đồng · `[GĐ]` = giả định, phải kiểm tra trong phiên 1

| Nguồn | Endpoint | Ghi chú |
|---|---|---|
| Steam Web API | `ISteamUserStats/GetNumberOfCurrentPlayers/v1?appid=` | Cần key; 100.000 lần gọi/ngày `[XM]`; chỉ giá trị hiện tại, không có lịch sử |
| Steam Store | `store.steampowered.com/api/appdetails?appids=<1 appid>&cc=us` | Không có tài liệu chính thức; ~200 request / 5 phút / IP `[CĐ]`; có trường `type`, `price_overview`, `genres`, `platforms`, `release_date`, `metacritic` `[GĐ]` |
| Steam Reviews | `IUserReviewsService/GetAppReviews/v1` + `IStoreBrowseService/GetItems/v1` | **D-040 (chốt 17/12/2026, phương án e):** tổng review + % tích cực + `review_score` lấy từ `GetItems` (`reviews.summary_filtered`, 100 game/request, khớp trang store); số `total_positive` / `total_negative` chính xác lấy từ `GetAppReviews` với **`languages[0]=all`** (`language=all` bị bỏ qua). `GetAppReviews` lệch nặng với vài game Valve (Dota 2, CS2) → không dùng làm tổng. `/appreviews` cũ đã chết `[XM – spike 17/12/2026]` |
| IsThereAnyDeal | Lookup `POST /lookup/id/shop/61/v1` (không cần key); giá `POST /games/prices/v3` (≤200 id); lịch sử `GET /games/history/v2` (mặc định 3 tháng, dùng `since`) | Key qua header `ITAD-API-Key`; 1.000 request / 5 phút, vượt → 429 + `Retry-After`; Steam = shop 61; tiền có `amountInt` `[XM – OpenAPI v2.11.0, 17/12/2026]`. Điều khoản: ghi nguồn ITAD, không sửa số liệu, dùng ngoài mục đích cá nhân nên xin phép qua api@isthereanydeal.com |
| IGDB | `api.igdb.com/v4` (Twitch OAuth client credentials) | 4 request/giây, 8 request đồng thời, 500 kết quả/request `[CĐ]`; `external_games` ánh xạ Steam appid, `aggregated_rating` `[GĐ]` |
| SteamSpy | `steamspy.com/api.php?request=appdetails&appid=` / `request=all&page=N` | Không cần key; 1 request/giây (appdetails), 1 request/phút (all) `[CĐ]`; số người sở hữu là **ước tính dạng khoảng** |

## 3. Thông số pipeline (đã chốt)

### Nguyên tắc
1. Bản gốc **chỉ thêm**, không sửa. Chạy lại không sinh dữ liệu trùng (idempotent).
2. `core` và `marts` dựng lại được hoàn toàn từ `raw` bằng `dbt build`.
3. Lỗi 1 game không làm hỏng cả lần chạy; lần chạy `failed` khi > 10% game lỗi, ngược lại `success_with_errors`.
4. Rate limiter riêng mỗi nguồn (`pipeline/src/gamepulse_pipeline/config/sources.yaml`); retry tối đa 5 lần, backoff + jitter cho lỗi mạng/429/5xx; tôn trọng `Retry-After`; không retry 4xx khác.
5. Job là hàm Python thuần; scheduler/Prefect chỉ bọc bên ngoài.

### Luồng
`collector` → ghi NDJSON gzip vào `data/raw/` (hoặc S3) → `raw_loader` nạp vào `raw.api_response` → ghi `ops.pipeline_run` → dbt chạy theo lịch riêng.

Key: `raw/source=<nguồn>/endpoint=<endpoint>/dt=YYYY-MM-DD/run_id=<uuid>/part-0001.ndjson.gz`
Mỗi dòng: `{request_key, params, http_status, fetched_at, payload}`.

### Lịch chạy (UTC)
| Job | Lịch |
|---|---|
| Người chơi | Mỗi giờ, phút 05 |
| dbt các model tag `hourly` | Mỗi giờ, phút 20 |
| Store (appdetails) → review → ITAD giá hiện tại → `dbt build` | Hằng ngày 01:00 |
| IGDB, SteamSpy | Chủ nhật |
| Chọn game, backfill lịch sử ITAD | Chạy tay 1 lần |

### Chọn 1.000 game (D-019)
- ~800 game có **tổng review cao nhất** + ~200 game **phát hành trong 12 tháng gần nhất** có tổng review ≥ ngưỡng (vd. 500, chốt sau khi xem dữ liệu).
- Chỉ lấy `type = game` (bỏ DLC, demo, soundtrack, tool).
- Nguồn ứng viên (đã làm ở Phiên 1): Steam `IStoreService/GetAppList` + `IStoreBrowseService/GetItems` (`type`, ngày phát hành, tổng review) thay cho SteamSpy `request=all` + appdetails. Giới hạn: tổng thời gian chạy 1 lần ≤ 2 giờ. Kết quả và ngưỡng thực tế: `docs/spike-results.md`.
- Kết quả ghi vào `dbt/seeds/tracked_games.csv` (`steam_appid,name,tracking_group,tracked_since`) và **commit vào git**. Danh sách cố định từ đó.

## 4. Thông số dbt (đã chốt)

| Lớp | Nội dung |
|---|---|
| `staging` (view) | 1 model/endpoint, parse JSONB, ép kiểu, loại trùng (giữ `fetched_at` mới nhất theo khoá + kỳ) |
| `intermediate` | `int_game_source_matching`, `int_price_observations` |
| `core` (table) | Khớp **đúng** `infra/db/02_core_tables.sql` |
| `marts` (table) | Khớp **đúng** `infra/db/03_marts_tables.sql` – **hợp đồng với App**, không đổi tên/xoá cột |

**Xử lý thiếu dữ liệu:** game bị gỡ → `is_available = false`, giữ lịch sử; game miễn phí → giá 0; chưa phát hành → giá null; lỗi khi lấy người chơi → **không có dòng** (không ghi 0, không nội suy); ngày phát hành không parse được → null.

**Ghép thực thể (5 tầng, theo thứ tự):** seed thủ công (1.0) → IGDB `external_games` (1.0) → ITAD lookup theo appid (1.0) → tên chuẩn hoá + năm phát hành, `pg_trgm` similarity ≥ 0,9 (0,7–0,9) → không khớp, xuất danh sách. Ghi `match_method`, `confidence` vào `core.game_source_map`.

**Lịch sử giá – SCD Type 2 (D-032):** gom mọi lần quan sát giá (log ITAD + appdetails hằng ngày) vào `int_price_observations`; dùng `LAG` phát hiện thay đổi, `LEAD` tính `valid_to`; **dựng lại toàn bộ bảng mỗi lần chạy**. Không dùng dbt snapshot. `marts.game_daily_price` trải ra theo ngày.

**Chỉ số:** công thức trong `dbt/seeds/metric_catalog.csv`. Wilson score z = 1,96. Một game tính đầy đủ vào **mọi** thể loại (D-039). Chỉ số cần 14 ngày mà chưa đủ → `NULL`.

**Test bắt buộc:** unique / not_null / relationships; giá ≥ 0; discount 0–100; người chơi ≥ 0; positive + negative = total (áp cho số từ `GetAppReviews`; tổng từ `GetItems` được lệch, chỉ cảnh báo khi lệch > 5%); SCD2 đúng 1 dòng current, không chồng lấn, `valid_from < valid_to`; freshness (người chơi 3 giờ, giá/review 36 giờ).

**Lưu ý:** thêm macro `generate_schema_name` để dbt dùng đúng tên schema `core`, `marts` (không ghép `staging_core`).

## 5. Thông số analytics-service

Express + TypeScript + Kysely (`CamelCasePlugin`) + zod + pino, user `analytics_ro` (chỉ đọc `marts`, `ops`). Cổng 3002.

| Endpoint | Đọc từ |
|---|---|
| `GET /health` | – |
| `GET /overview` | KPI (số game, tổng người chơi, % đang giảm giá, số game ở giá thấp nhất), top 10 người chơi, thể loại tăng mạnh, best deals |
| `GET /genres/trends?taxonomy&from&to` | `marts.genre_daily_trends` |
| `GET /prices/distribution?genre` | `marts.genre_price_stats`, `marts.price_buckets` |
| `GET /discounts/top?limit&minDiscount` | `marts.top_discounts` |
| `GET /platforms` | `marts.platform_summary`, `marts.store_price_gap` |
| `GET /sources/status` | `marts.source_status`, `marts.metric_catalog`, `ops.pipeline_run` |
| `GET /correlations` | Nếu kịp |

Quy ước: JSON camelCase; ISO 8601 UTC; tiền `{amount, currency}`; `meta.dataAsOf`; lỗi `{error:{code,message,requestId}}`; chỉ số chưa đủ dữ liệu → `null` + `insufficientData: true`; cache trong bộ nhớ 5 phút; `Cache-Control: public, max-age=300`.

## 6. Các phiên làm việc với Claude Code

Mỗi phiên: **mở phiên mới**, dán đúng câu lệnh ở dưới. Không cần giải thích lại dự án.

### Phiên 0 – Chuẩn bị (bạn tự làm, không tốn token)
- Cài Docker Desktop, Python 3.12, Node LTS, Git. Làm trên nhánh `feature/data` (tạo từ `origin/integration`); mọi lệnh chạy trong thư mục lồng `Project-GamePulse/`.
- `copy .env.example .env` rồi điền key. Máy Data: Postgres 18 cài trực tiếp, tạo database `gamepulse` và chạy `infra/db/01..06` bằng psql (lệnh trong `CLAUDE.md`). Máy có Docker: `docker compose -f docker-compose.dev.yml up -d`.
- Key: Steam Web API, ITAD (xác minh email) – bắt buộc. Twitch (IGDB) – tuỳ chọn, cần bật 2FA tài khoản Twitch; chưa có thì IGDB tự bỏ qua.

### Phiên 1 – Spike + collector người chơi chạy liên tục (ưu tiên cao nhất)
**Xong khi:**
- `pipeline` có: HTTP client chung, storage (local/S3), `raw_loader`, `run_tracker`, collector người chơi.
- Đã gọi thử mọi endpoint ở mục 2 với 5 game; lưu response mẫu vào `pipeline/tests/fixtures/`; ghi kết quả kiểm tra các điểm `[GĐ]` vào `docs/spike-results.md`.
- `tracked_games.csv` có ~1.000 game và đã commit.
- Scheduler chạy collector người chơi **mỗi giờ** trên máy, dữ liệu vào `raw.api_response` và `ops.pipeline_run`.
- Collector lấy danh sách game từ `admin.tracked_game` (nếu có dòng active), không thì từ seed CSV.

**Câu lệnh:**
> Đọc `CLAUDE.md` và `docs/data-plan.md`. Làm Phiên 1. Thử với 5 game trước rồi mới chạy 1.000 game. Chỉ hỏi lại khi bị chặn (thiếu key, API trả khác dự kiến).

### Phiên 2 – Thu thập đầy đủ + dbt core
**Xong khi:** collector store, review, ITAD (giá hiện tại + backfill lịch sử) chạy được và vào lịch hằng ngày; dbt `staging`, `intermediate`, `core` build thành công; SCD2 giá đúng và qua test; tỷ lệ ghép ITAD được báo cáo.

**Câu lệnh:**
> Đọc `CLAUDE.md`, `docs/data-plan.md`, `docs/spike-results.md`. Làm Phiên 2. Chỉ hỏi lại khi bị chặn.

### Phiên 3 – Marts + analytics-service
**Xong khi:** 11 bảng marts build đúng cột theo `infra/db/03_marts_tables.sql`; mọi test pass; analytics-service chạy với 7 endpoint, có test, có `server.ts` + `Dockerfile` và được thêm vào `docker-compose.prod.yml`/`deploy.yml`; xuất `openapi.json`; retry worker cho `admin.retry_request` chạy được; xuất bản dump `core` + `marts` cho thành viên App.

**Câu lệnh:**
> Đọc `CLAUDE.md`, `docs/data-plan.md`. Làm Phiên 3. Chỉ hỏi lại khi bị chặn.

### Phiên 4 – Mở rộng (nếu còn thời gian)
IGDB (thể loại IGDB, công ty, console, `aggregated_rating`), SteamSpy (tag, owners), Prefect thay scheduler, trang `/correlations`.

## 7. Mẹo tiết kiệm token
1. Mỗi phiên một mục tiêu; mở phiên mới thay vì kéo dài một phiên.
2. Báo lỗi chỉ dán phần cuối của thông báo lỗi.
3. Thử với 5 game trước.
4. Khi chốt quyết định mới, cập nhật `CLAUDE.md` / file này thay vì giải thích lại trong chat.
