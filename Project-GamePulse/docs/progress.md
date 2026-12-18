# Tiến độ phần Data

> Cập nhật sau mỗi bước xong và trước khi dừng. Đọc file này trước khi làm tiếp (kể cả sau khi context bị compact).
> Kế hoạch các phiên: `docs/data-plan.md` mục 6. Kết quả kiểm tra API: `docs/spike-results.md`.

Cập nhật lần cuối: 2026-12-18

## Phiên hiện tại

**Bàn giao dữ liệu cho DevOps (mục 3 `DEPLOYMENT_HANDOFF.md`): xong (2026-12-18).** `docs/handoff/DATA_HANDOFF.md` + dump 5 schema (ngoài Git) đã kiểm tra nạp thử. Làm trên nhánh `feature/data-handoff` (tạo từ `origin/integration`, đã gộp 5 commit docs còn thiếu của `feature/data`); cần mở PR → `integration`.
Tiếp theo theo kế hoạch: Phiên 4 – mở rộng (IGDB, SteamSpy, Prefect thay scheduler, `/correlations`). Chưa bắt đầu.

`feature/data` đã được App gộp vào `integration` (merge `e6aeb13`).

## Các phiên

| Phiên | Mục tiêu | Trạng thái |
|---|---|---|
| 0 | Chuẩn bị: key, database, môi trường | Xong |
| 1 | Spike + collector người chơi chạy liên tục | Xong |
| 2 | Thu thập đầy đủ + dbt core | Xong |
| 3 | Marts + analytics-service | Xong |
| 4 | Mở rộng: IGDB, SteamSpy, Prefect, `/correlations` | Chưa bắt đầu |

## Việc đã xong

### Phiên 1 – Spike + collector người chơi
| Việc | Commit |
|---|---|
| Config, HTTP client (rate limit, retry, Retry-After), storage local/S3, raw_loader, run_tracker, unit test | `b1e954d` |
| Spike 5 game, fixtures, `docs/spike-results.md` | `52a2b85` |
| `dbt/seeds/tracked_games.csv` 1.000 game (D-019) | `3ea64bc` |
| Collector người chơi mỗi giờ + APScheduler (1.000/1.000 game, 0 lỗi, ~200 s) | `05f6a23` |
| Sửa lỗi ruff để CI pipeline pass | `8a69f2d` |

### Phiên 2 – Thu thập đầy đủ + dbt core
| Việc | Commit |
|---|---|
| Ghi quyết định nguồn review D-040 | `2a5f849` |
| Collector store, review (D-040), ITAD (lookup, giá, lịch sử 2 năm); `flows/daily.py`; dbt runner; scheduler 3 job | `06eb450` |
| dbt staging / intermediate / core (17 bảng, contract, 98/98 cột khớp `02`), SCD2 giá, test | `44b9020` |
| Bỏ `dbt/.user.yml` khỏi git | `04892dd` |
| Kết quả Phiên 2 (ghép ITAD 100%), phát hiện `purchase_type`, README | `0757bb4` |

### Phiên 3 – Marts + analytics-service
| Việc | Commit |
|---|---|
| 11 bảng marts (contract, 118/118 cột khớp `03`), kết quả test → `ops.data_quality_result`, retry worker | `53b5de4` |
| Dump core + marts cho App (`flows/dump.py`), khôi phục thử 0 lỗi | `efcc1a2` |
| analytics-service 7 endpoint, `openapi.json`, Dockerfile, 25 test | `7a17213` |
| Patch CI/CD analytics bàn giao cho App (`docs/handoff/`) | `76ed4f2` |
| Đọc `PG_DUMP_PATH` từ `.env` | `a21ad32` |
| Kiểm tra end-to-end (`docs/e2e-check.md`) | `1bea249` |
| Giá thấp nhất: bỏ khoảng `regular_price = 0` của game trả phí | `dde82d3` |
| Giá: ưu tiên ITAD, Steam chỉ khi không có ITAD; chọn deal gói thường khi ITAD có 2 deal Steam | `517dacb` |
| Lưu handoff triển khai của App (`docs/handoff/DEPLOYMENT_HANDOFF.md`) | `0e059d0` |
| `pipeline/scripts/start-scheduler.ps1` (chạy scheduler trong cửa sổ riêng) | `60cfbd8` |
| Mục "Ghi tiến độ" trong CLAUDE.md + file này | `afca3d6` |
| Dashboard tiến độ (https://claude.ai/artifact/H5XoS1toyWEi3rNfEMAbfv) + `pipeline/scripts/progress_to_json.py` | `fafa08b` |
| Bàn giao dữ liệu: kiểm tra dữ liệu + quota, dump 5 schema (custom + plain SQL, nạp thử khớp 44/44 bảng, quyền khớp, dbt build trên bản khôi phục 150 pass/1 warn), `docs/handoff/DATA_HANDOFF.md` | (xem git log) |

## Việc đang làm dở

- Không có việc dở trong code.
- **Thư mục làm việc đang ở nhánh `feature/data-handoff`** (code `integration`). Scheduler chạy từ chính thư mục này nên các lần dbt tiếp theo dùng model của `integration` (`marts.source_status` là view). Tiến trình scheduler vẫn giữ code Python đã nạp từ `feature/data` đến khi khởi động lại.
- Dump bàn giao: `data/dumps/handoff-2026-12-18/` (`gamepulse_data_2026-12-18.dump` 55,5 MB, `.sql.gz` 55,6 MB, `.sql` 416 MB, `SHA256SUMS`), chụp 2026-12-18 10:22 UTC. Chưa gửi cho DevOps.
- **Scheduler đang chạy** trong cửa sổ PowerShell riêng do người dùng mở bằng `pipeline/scripts/start-scheduler.ps1` (khởi động lại 16:50 giờ máy, 2026-12-18, đã đọc `PG_DUMP_PATH` từ `.env`; 1 tiến trình). Lịch: người chơi :05, dbt hourly :20, job hằng ngày 01:00 UTC (store → reviews → ITAD → dbt build → dump), retry worker 30 s. Máy phải bật và cửa sổ phải mở.
- Job hằng ngày qua scheduler đã chạy lần đầu (2026-12-18 08:00 giờ máy): store, reviews, ITAD, dbt build thành công (110 test: 109 pass, 1 warn); bước dump lỗi (thiếu `PG_DUMP_PATH`, đã sửa: người dùng điền vào `.env`, scheduler khởi động lại), đã dump tay lúc 16:46: `data/dumps/dt=2026-12-18/core_marts.dump` (2,8 MB, khôi phục thử 0 lỗi). Dữ liệu người chơi: 24 giờ liên tục từ 2026-12-17 09:00 UTC.

## Quyết định người dùng đã trả lời

| Ngày | Câu hỏi | Trả lời |
|---|---|---|
| 2026-12-17 | Nguồn tổng review (a–e) | **(e)**, ghi là D-040: tổng/% từ `GetItems`, positive/negative từ `GetAppReviews` (`languages[0]=all`, `purchase_type` 0/1 theo `counts_all_purchases`) |
| 2026-12-17 | Gộp `feature/data` vào `integration`? | Chưa gộp, làm tiếp |
| 2026-12-17 | Commit CI `a00a406` (sửa `.github/`, compose, `.env.prod.example`) | Không push; xuất thành patch `docs/handoff/analytics-ci.patch` cho App, gỡ khỏi nhánh |
| 2026-12-17 | `PG_DUMP_PATH` | Đọc từ `.env`; người dùng tự điền giá trị |
| 2026-12-17 | Giá thấp nhất lịch sử khi ITAD ghi 0/0 | Bỏ các khoảng `regular_price = 0` của game trả phí khi tính (không dùng `historyLow` của ITAD) |
| 2026-12-17 | Giá hiện tại khi Steam appdetails ≠ ITAD | Ưu tiên ITAD; Steam chỉ cho game không có giá ITAD |
| 2026-12-17 | Theo dõi tiến độ trực quan | Dashboard riêng tư trên claude.ai, cập nhật mỗi lần sửa `progress.md` |
| 2026-12-17 | Scheduler chạy ở đâu | Trong cửa sổ PowerShell riêng do người dùng mở (`start-scheduler.ps1`), không chạy trong Claude Code |
| 2026-12-18 | Bàn giao dữ liệu | Nhánh mới `feature/data-handoff` từ `origin/integration`; dump gồm raw, staging, core, marts, ops (không có admin), 2 bản custom + plain SQL, lưu ngoài Git |
| 2026-12-18 | Mật khẩu `postgres` local | Người dùng cung cấp trong chat; dùng qua `PGPASSWORD`, không ghi vào repo |

Quyết định kỹ thuật do Data tự chốt (ghi trong code/docs): khoá ổn định `game_id = steam_appid`, `genre_id` = id Steam, `store_id` = id shop ITAD; seed ở schema `staging`; `marts.metric_catalog` tạo bằng model `mart_metric_catalog`; khôi phục dump bằng `DROP SCHEMA ... CASCADE` + `pg_restore` (không dùng `--clean`).

## Rà soát trước PR (2026-12-17, HEAD `3efeaad`)

- Đồng bộ với origin; `integration` không có commit mới; gộp thử không xung đột.
- Chạy lại các workflow trên bản checkout sạch: `ci-pipeline` (ruff, pytest 49 pass + 1 skip, pip-audit), `ci-services` (catalog, admin build + test, audit), `ci-frontend` (frontend, admin-ui build, audit): đều qua. analytics-service (chưa có trong CI): build, audit, 18 unit test qua.
- Python chạy bằng 3.13 (máy không có 3.12); `ruff --target-version py312` không báo lỗi.
- Không có secret, `.env`, dump, log hay file > 500 KB trong diff.
- Tiêu chí Phiên 3 chưa làm trong nhánh: đưa analytics vào `docker-compose.prod.yml`/`deploy.yml` → đã chuyển cho App bằng `docs/handoff/analytics-ci.patch` (quyết định của người dùng).

## Lỗi / vấn đề còn mở

Mức: **Cần bạn làm** (việc của người dùng) · **Trung bình** · **Nhỏ** · **Thông tin** (không cần làm gì). Chi tiết kiểm tra: `docs/e2e-check.md`.

| Vấn đề | Thuộc | Mức |
|---|---|---|
| Steam key có thể đã lộ một lần ra console trong spike (logger httpx). Đã chặn; key không nằm trong file hay commit nào. Nên đổi key | Bảo mật | Cần bạn làm |
| Mở PR `feature/data-handoff` → `integration` (link: `https://github.com/KayMeo/Project-GamePulse/compare/integration...feature/data-handoff?expand=1`) và gửi dump + `SHA256SUMS` cho DevOps ngoài Git | Quy trình | Cần bạn làm |
| Image pipeline có `pg_dump` 16: nếu RDS chạy PostgreSQL 17/18 thì bước dump hằng ngày sẽ lỗi (không ảnh hưởng thu thập/dbt) – ghi trong `DATA_HANDOFF.md` mục 6 | App | Trung bình |
| Khoảng trống dữ liệu người chơi từ lúc dump đến lúc bật pipeline AWS không bù được; có thể dump lại ngay trước khi khôi phục | Vận hành | Trung bình |
| ITAD: mỗi lần chạy hằng ngày dùng hết cửa sổ 1.000 request/5 phút, 1 lần 429 (đã retry thành công); có thể hạ `max_requests_per_window` xuống ~950 | Data | Nhỏ |
| catalog-service: cột `date` lệch 1 ngày theo múi giờ máy; trả snake_case và số dạng chuỗi | App | Trung bình |
| `source_status.dq_tests_failed` đếm cả test warn là lỗi | Data | Nhỏ |
| `source_status.match_rate` `null` cho nguồn Steam | Data | Nhỏ |
| `marts.source_status` là view trên `integration` (dbt `materialized='view'`); dump bàn giao khớp định nghĩa này, `infra/db/03` vẫn ghi là bảng | App | Thông tin |
| Giá thấp nhất chỉ tính trên 2 năm backfill (có thể cao hơn `storeLow` của ITAD) | Data | Nhỏ |
| Dung lượng raw tăng ~12 MB/ngày (~5–6 GB/năm); có thể lấy appdetails thưa hơn | Vận hành | Nhỏ |
| Patch CI analytics chưa kiểm tra `docker build` và chưa chạy workflow trên GitHub | App | Thông tin |
| Token GitHub trên máy thiếu quyền `workflow` (không cần nữa: CI/CD chuyển cho App qua patch) | Môi trường | Thông tin |
| `admin.tracked_game` rỗng → pipeline và dbt dùng seed CSV; tự chuyển khi App chạy `import-tracked` | App | Thông tin |
| Chỉ số tăng trưởng đang `null` (cần 7–14 ngày dữ liệu, bắt đầu 2026-12-17) – đúng quy tắc | Data | Thông tin |
| Dữ liệu IGDB, tag, owners, console trống đến Phiên 4 (bảng đã có cấu trúc) | Data | Thông tin |
| `/correlations` (UC-06) chưa làm – Phiên 4, "nếu kịp" | Data | Thông tin |
| 1 cảnh báo dbt đã biết: `assert_review_snapshot_consistent` (2/1.000 game từ 2026-12-18) | Data | Thông tin |
| Các dòng `ops.pipeline_run` trước `06eb450` có `finished_at` sai (lỗi đã sửa) | Data | Thông tin |
