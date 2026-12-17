# Kiểm tra end-to-end phần Data

- Thời điểm: 2026-12-17, 20:55–21:05 giờ máy (UTC+7), nhánh `feature/data` @ `f9e7029`.
- Máy Data: Windows, PostgreSQL 18 local, database `gamepulse`.
- Phạm vi: chỉ kiểm tra, **không sửa code**, không đọc `.env` (service tự nạp `.env` khi khởi động).

## 1. Database

`ANALYZE` toàn database, sau đó đếm chính xác (`count(*)`) từng bảng. Các model staging của dbt là **view**, không nằm trong bảng dưới.

| Schema | Bảng | Số dòng | Dung lượng | Ghi chú |
|---|---|---:|---:|---|
| raw | api_response | 10.552 | 101 MB | |
| staging | tracked_games (seed) | 1.000 | 104 kB | |
| staging | metric_catalog (seed) | 35 | 16 kB | |
| staging | manual_game_mapping (seed) | **0** | 8 kB | rỗng – xem dưới |
| core | dim_game | 1.000 | 576 kB | |
| core | dim_source | 4 | 32 kB | |
| core | dim_genre | 12 | 32 kB | |
| core | dim_company | 1.032 | 152 kB | |
| core | dim_platform | 3 | 32 kB | |
| core | dim_store | 1 | 32 kB | chỉ Steam (ITAD shop 61) |
| core | dim_tag | **0** | 16 kB | rỗng – xem dưới |
| core | game_source_map | 1.000 | 240 kB | |
| core | bridge_game_genre | 2.899 | 264 kB | |
| core | bridge_game_company | 2.400 | 352 kB | |
| core | bridge_game_platform | 1.495 | 200 kB | |
| core | bridge_game_tag | **0** | 8 kB | rỗng – xem dưới |
| core | fact_player_snapshot | 3.005 | 400 kB | 4 giờ có dữ liệu |
| core | fact_price_history | 21.986 | 3,0 MB | SCD2, 995 game |
| core | fact_review_snapshot | 1.000 | 184 kB | 1 ngày |
| core | fact_critic_score | 417 | 112 kB | Metacritic từ appdetails |
| core | fact_owner_estimate | **0** | 16 kB | rỗng – xem dưới |
| marts | game_summary | 1.000 | 1,1 MB | |
| marts | game_daily_players | 1.000 | 152 kB | 1 ngày |
| marts | game_daily_price | 637.062 | 75 MB | trải SCD2 theo ngày, ~2 năm |
| marts | genre_daily_trends | 12 | 32 kB | 1 ngày × 12 thể loại |
| marts | genre_price_stats | 12 | 32 kB | |
| marts | price_buckets | 13 | 32 kB | |
| marts | top_discounts | 100 | 64 kB | |
| marts | platform_summary | 3 | 32 kB | |
| marts | store_price_gap | 1 | 32 kB | chỉ Steam |
| marts | source_status | 6 | 32 kB | |
| marts | metric_catalog | 35 | 32 kB | |
| ops | pipeline_run | 26 | 48 kB | |
| ops | data_quality_result | 190 | 80 kB | |
| admin | user_account | **0** | 24 kB | rỗng – xem dưới |
| admin | session | **0** | 16 kB | rỗng – xem dưới |
| admin | audit_log | **0** | 16 kB | rỗng – xem dưới |
| admin | tracked_game | **0** | 16 kB | rỗng – xem dưới |
| admin | retry_request | **0** | 48 kB | rỗng – xem dưới |

### Bảng rỗng và lý do

| Bảng | Lý do | Loại |
|---|---|---|
| `core.dim_tag`, `core.bridge_game_tag`, `core.fact_owner_estimate` | Nguồn SteamSpy (tag, owners) thuộc Phiên 4, chưa có collector | Chưa chạy (theo kế hoạch) |
| `staging.manual_game_mapping` | Không cần ghép tay: ITAD lookup ghép được 1.000/1.000 game | Bình thường |
| `admin.user_account`, `admin.session`, `admin.audit_log` | admin-service (của App) chưa chạy trên máy Data | Chưa chạy (ngoài phần Data) |
| `admin.tracked_game` | App chưa chạy `import-tracked` → pipeline và dbt dùng seed CSV (đúng thiết kế) | Chưa chạy (ngoài phần Data) |
| `admin.retry_request` | Các yêu cầu thử retry worker đã được xoá sau khi kiểm tra; Admin Dashboard chưa tạo yêu cầu thật | Bình thường |

Không có bảng nào rỗng vì lỗi. Không bảng nào rỗng vì "chưa đủ ngày": các chỉ số cần nhiều ngày nằm ở **cột** (`null`), không phải bảng rỗng (xem mục 4).

## 2. Pipeline

### Lần chạy gần nhất của từng flow (`ops.pipeline_run`)

| Flow | Bắt đầu (giờ máy) | Kết thúc | Trạng thái | Fetched | Loaded | Lỗi | Tổng số lần chạy (ok / lỗi) |
|---|---|---|---|---:|---:|---:|---|
| ingest_players_hourly | 12-17 20:05 | 20:08:20 | success | 1.000 | 1.000 | 0 | 6 (5 / 1) |
| ingest_store_daily | 12-17 18:23 | 18:23:53 ¹ | success | 1.000 | 1.000 | 0 | 2 (2 / 0) |
| ingest_reviews_daily | 12-17 18:53 | 19:09:56 | success | 1.010 | 1.010 | 0 | 3 (3 / 0) |
| ingest_itad_daily | 12-17 18:23 | 18:23:53 ¹ | success | 1.007 | 1.007 | 0 | 2 (2 / 0) |
| transform_daily (dbt build) | 12-17 19:59 | 19:59:59 | success | 151 | 151 | 0 | 4 (4 / 0) |
| transform_hourly (dbt +tag:hourly) | 12-17 20:20 | 20:20:16 | success | 110 | 110 | 0 | 3 (3 / 0) |
| dump_core_marts | 12-17 20:11 | 20:12:00 | success | 1 | 1 | 0 | 1 (1 / 0) |
| bootstrap_tracked_games | 12-17 17:59 | 18:01:14 | success | 1 | 6 | 0 | 4 (2 / 2) |
| dbt_parse | 12-17 18:27 | 18:27:16 | success | 0 | 0 | 0 | 1 (1 / 0) |

¹ Chạy trước khi sửa lỗi transaction (`06eb450`) nên `finished_at` bị sai: `now()` bị giữ ở thời điểm bắt đầu transaction, không phản ánh thời gian chạy thật (store thực tế chạy ~29 phút). Các lần lỗi cũ (bootstrap 2 lần: 429 và lỗi tách dòng U+2028; người chơi 1 lần: lần thử đầu Phiên 1) đã được sửa và chạy lại thành công. Không có lần chạy nào kẹt ở `running`.

Job hằng ngày qua scheduler (01:00 UTC = 08:00 giờ máy) **chưa chạy lần nào**: các bước daily ở trên đều chạy tay trong lúc phát triển. Lần đầu theo lịch: 2026-12-18 08:00 giờ máy.

### Collector người chơi

| Chỉ số | Giá trị |
|---|---|
| Số lần chạy | 6 (5 thành công, 1 lỗi ở lần thử đầu) |
| Lần gần nhất | 20:05 giờ máy: 1.000/1.000 game có dữ liệu, 0 lỗi, 201 s |
| Giờ (UTC) có snapshot trong `core.fact_player_snapshot` | 09:00 (5 game, thử), 11:00, 12:00, 13:00 (mỗi giờ 1.000 game) |

Hai lần chạy trong cùng giờ 13:00 UTC (retry 20:01 và lịch 20:05) được gộp thành 1 snapshot/game/giờ, đúng thiết kế.

### Scheduler

| Kiểm tra | Kết quả |
|---|---|
| Tiến trình | **Đang chạy**: PID 22596 (launcher của venv) → 9020 (Python), tạo lúc 20:47:52, cha là PowerShell 28952 do người dùng mở bằng `scripts/start-scheduler.ps1` |
| Số bản | 1 (2 tiến trình là launcher + interpreter của cùng một scheduler) |
| Log | `pipeline/logs/scheduler.log`: khởi động lúc 20:47:53, lịch players :05, dbt hourly :20, daily 01:00 UTC, retry 30 s |

## 3. dbt

`dbt build` đầy đủ đã chạy hôm nay (19:59, 151 node, 0 lỗi) → chạy `dbt test` và `dbt source freshness` (gọi trực tiếp, không ghi vào `ops`).

| Lệnh | Kết quả | Thời gian |
|---|---|---|
| `dbt test` | **110 test: 109 pass, 1 warn, 0 fail, 0 error** | 9,2 s |
| `dbt source freshness` | 3/3 pass (`players_feed`, `reviews_feed`, `prices_feed`) | ~1 s |

| Test không pass | Mức | Số dòng | Giải thích |
|---|---|---:|---|
| `assert_review_snapshot_consistent` | warn | 1 | 1/1.000 game lệch > 5% giữa tổng review của `GetItems` và `GetAppReviews` (game mới, review tăng nhanh giữa 2 lần gọi). Cảnh báo có chủ đích (D-040). |

## 4. analytics-service

Khởi động bằng `tsx src/server.ts` (cổng 3002, user `analytics_ro`), gọi mỗi endpoint 2 lần (lần 1: chưa có cache, lần 2: có cache), sau đó tắt (cổng 3002 đã trống).
analytics-service không có endpoint theo từng game; game mẫu **730** được kiểm tra trong `/overview` (top người chơi), thể loại mẫu **Action**.

| Endpoint | HTTP | Lần 1 | Lần 2 | Dữ liệu | insufficientData | Cache-Control |
|---|---|---:|---:|---|---|---|
| `/health` | 200 | 84 ms | 14 ms | `status ok`, `database connected` | – | no-store |
| `/overview` | 200 | 67 ms | 15 ms | 4 KPI, top 10, 5 thể loại tăng, 5 deal | 15/15 `true` | max-age=300 |
| `/genres/trends` | 200 | 8 ms | 2 ms | 12 thể loại × 1 ngày | 12/12 `true` | max-age=300 |
| `/genres/trends?genre=Action` | 200 | 20 ms | 2 ms | 1 thể loại, 1 điểm | 1/1 `true` | max-age=300 |
| `/genres/trends?taxonomy=igdb` | 200 | 2 ms | 24 ms | rỗng (IGDB: Phiên 4) | – | max-age=300 |
| `/prices/distribution` | 200 | 24 ms | 25 ms | 12 thể loại, 8 bucket giá + 5 bucket giảm | – | max-age=300 |
| `/prices/distribution?genre=Action` | 200 | 5 ms | 25 ms | 1 thể loại | – | max-age=300 |
| `/discounts/top` | 200 | 16 ms | 1 ms | 20 game | – | max-age=300 |
| `/discounts/top?limit=5&minDiscount=75` | 200 | 2 ms | 17 ms | 5 game, đều ≥ 75% | – | max-age=300 |
| `/platforms` | 200 | 16 ms | 2 ms | 3 nền tảng, 1 store | – | max-age=300 |
| `/sources/status` | 200 | 20 ms | 10 ms | 6 nguồn, 35 chỉ số, 20 lần chạy | – | max-age=60 |
| `/prices/distribution?genre=NoSuchGenre` | 404 | 23 ms | 11 ms | `GENRE_NOT_FOUND` | – | – |
| `/discounts/top?limit=500` | 400 | 19 ms | 13 ms | `VALIDATION_ERROR` (limit ≤ 100) | – | – |
| `/genres/trends?from=2026-12-10&to=2026-12-01` | 400 | 21 ms | 29 ms | `VALIDATION_ERROR` (from ≤ to) | – | – |
| `/nope` | 404 | 12 ms | 24 ms | `NOT_FOUND` | – | – |

Thời gian dưới 100 ms ở mọi endpoint; chênh lệch giữa lần 1 và lần 2 ở mức vài chục ms là nhiễu đo trên Windows.

**Mẫu dữ liệu:**
- KPI: 1.000 game theo dõi, 7.889.978 người chơi hiện tại, 18,29% game có giá đang giảm, 121 game đang ở giá thấp nhất lịch sử.
- Game 730 (Counter-Strike 2): đứng đầu top người chơi với 1.083.801 người; `playerGrowth7d = null`, `insufficientData = true` (đúng: cần 14 ngày).
- Thể loại Action: 624 game (517 trả phí), giá trung vị $29.99, 131 game đang giảm, tỷ lệ tích cực trung vị 0,8825; reach 0,7723.
- Mọi endpoint có giá trả `meta.attribution` = "Price data by IsThereAnyDeal" (+ link).
- `insufficientData: true` ở mọi chỉ số tăng trưởng là **đúng quy tắc 9**: dữ liệu bắt đầu 2026-12-17, cần 14 ngày.
- `/sources/status`: steam_players, steam_store, steam_reviews, itad `ok`; igdb, steamspy `stale` (chưa có collector).

## 5. catalog-service (của App, chỉ gọi thử)

Khởi động bằng `tsx src/server.ts` (cổng 3001), gọi thử, sau đó tắt (cổng 3001 đã trống).

| Endpoint | HTTP | Thời gian | Đọc từ | Kết quả |
|---|---|---:|---|---|
| `/health` | 200 | 88 ms | – | `database connected` |
| `/games?sort=players&limit=3` | 200 | 13 ms | `marts.game_summary` | 3 game, đầu tiên Counter-Strike 2 |
| `/games?genre=Action&sort=rating&limit=3` | 200 | 16 ms | `marts.game_summary` | 3 game |
| `/games/730` | 200 | 15 ms | `marts.game_summary` | Counter-Strike 2, đủ trường |
| `/games/730/prices` | 200 | 16 ms | `core.fact_price_history` | 1 khoảng giá (miễn phí) |
| `/games/730/players` | 200 | 5 ms | `core.fact_player_snapshot` | 4 snapshot |
| `/games/730/reviews` | 200 | 14 ms | `core.fact_review_snapshot` | 10.031.080 review |
| `/games/compare?ids=730,570` | 200 | 15 ms | `marts.game_summary` | 2 game |

**Kết luận:** catalog đọc được dữ liệu thật do dbt tạo ở cả `core` và `marts`; hợp đồng cột giữa hai bên khớp.

## Vấn đề phát hiện

| # | Vấn đề | Thuộc | Mức | Đề xuất |
|---|---|---|---|---|
| 1 | `marts.source_status.dq_tests_failed` đếm cả test **warn** là lỗi (steam_reviews hiện `failed = 1`, thực ra là cảnh báo D-040) | Data (`dbt/models/marts/source_status.sql`) | Nhỏ | Tách `warn` ra khỏi `failed`, hoặc chỉ đếm `status = 'fail'` |
| 2 | ~~11/829 game trả phí có `historical_low = 0`~~ do ITAD ghi các khoảng `price = 0, regular = 0` (game không bán). **Đã sửa** (quyết định người dùng): game trả phí bỏ các khoảng `regular_price = 0` khi tính giá thấp nhất. Còn 5 game = 0, đều là đợt tặng 100% thật (Vermintide 2, Black Desert, Graveyard Keeper, House Flipper, Car Mechanic Simulator 2018) | Data | Đã xử lý | – |
| 3 | `marts.source_status.match_rate` chỉ có giá trị cho `itad`; các nguồn Steam là `null` | Data | Nhỏ | Steam là nguồn gốc của `game_id` nên tỷ lệ ghép luôn 100%; có thể ghi 1.0 hoặc giữ `null` và ghi chú trên giao diện |
| 4 | catalog trả cột kiểu `date` lệch 1 ngày: đổi sang giờ máy rồi xuất UTC (`release_date` của 730 là `2012-08-20T17:00Z`, đúng là `2012-08-21`; `snapshot_date` cũng vậy). Trên EC2 (UTC) không lệch ngày nhưng vẫn không đúng định dạng ngày | App (`services/catalog`) | Trung bình | Parse `date` (OID 1082) thành chuỗi `YYYY-MM-DD` như analytics-service |
| 5 | catalog trả snake_case (`game_id`) và số dạng chuỗi (`"0.00"`, `"730"`), trái quy ước API (camelCase, tiền `{amount, currency}`) | App (`services/catalog`) | Trung bình | Thêm `CamelCasePlugin` + bộ parse numeric/int8 |
| 6 | `marts.game_daily_price` 637.062 dòng / 75 MB cho 1.000 game (2 năm × mỗi ngày) | Data | Nhỏ (hiện tại) | Theo dõi; nếu lớn dần có thể giới hạn khoảng ngày hoặc dựng incremental |
| 7 | Một số lần chạy cũ có `finished_at` sai (trước `06eb450`) | Data | Thông tin | Đã sửa; dữ liệu lịch sử giữ nguyên |
| 8 | analytics-service chưa có trong CI/compose/deploy | App (patch ở `docs/handoff/`) | Thông tin | Bên App áp dụng `analytics-ci.patch` |
| 9 | Giá Steam appdetails và deal ITAD khác nhau ở một số game (12/808 cùng ngày), vd. HITMAN World of Assassination: Steam 29,99, ITAD 69,99, nhiều khả năng là 2 gói khác nhau. Quan sát Steam mới nhất trở thành giá hiện tại trong SCD2 | Data (`int_price_observations`) | Trung bình | Cần quyết định: ưu tiên ITAD cho game có map ITAD (chỉ dùng Steam khi ITAD không có giá), hay giữ như hiện tại |
| 10 | Lịch sử giá chỉ backfill 2 năm nên giá thấp nhất có thể cao hơn của ITAD (vd. Age of Empires III DE: 27,99 so với `storeLow` Steam 14,99) | Data | Nhỏ | Chấp nhận (M-G02 ghi "across available history") hoặc backfill xa hơn |

Không có lỗi chặn: không model/test dbt nào fail, không endpoint nào lỗi 5xx, không lần chạy pipeline nào kẹt.

## Kết luận: sẵn sàng mở PR hay chưa

**Sẵn sàng mở PR** `feature/data` → `integration`.

- Pipeline, dbt (0 fail), analytics-service (7/7 endpoint) chạy đúng với dữ liệu thật; catalog của App đọc được `core` + `marts` do dbt tạo.
- Vấn đề #1, #3, #6, #10 nhỏ, có thể sửa ở PR sau. #2 đã sửa (`dbt build` lại phần bị ảnh hưởng: 47/47 pass). #9 cần quyết định nguồn ưu tiên cho giá hiện tại; không ảnh hưởng hợp đồng cột nên không chặn PR.
- Vấn đề #4, #5, #8 thuộc phần App, nằm ngoài PR này; nên báo cho App.
