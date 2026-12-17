# Kết quả spike – Phiên 1 (17/12/2026)

> 5 game: 730 (Counter-Strike 2), 570 (Dota 2), 1091500 (Cyberpunk 2077), 1245620 (ELDEN RING), 413150 (Stardew Valley).
> Script: `pipeline/scripts/spike.py`. Response mẫu: `pipeline/tests/fixtures/*.json` (mỗi file có `_meta` gồm URL đã bỏ key, HTTP status, thời điểm, ghi chú; và `payload`).
> Mạng: 1 máy, 1 IP, gọi tuần tự. Không chạm giới hạn nào trong spike (không gặp 429).

## Tóm tắt

| Điểm cần kiểm tra | Kết quả |
|---|---|
| Steam players: chỉ có giá trị hiện tại | ✅ Đúng |
| appdetails có `type`, `price_overview`, `genres`, `platforms`, `release_date`, `metacritic` `[GĐ]` | ✅ Có, nhưng `price_overview` không có ở game miễn phí, `metacritic` có thể thiếu |
| appdetails 1 appid / request `[GĐ ngầm]` | ✅ Đúng: nhiều appid → **400**, trừ khi `filters=price_overview` |
| GetAppReviews có `review_score`, `review_score_desc`, `total_positive/negative/reviews` `[GĐ]` | ⚠️ Có trường, nhưng số liệu khác dự kiến – xem mục 3. **Đã chốt phương án (e) – D-040.** |
| `/appreviews` cũ đã deprecated | ✅ Xác nhận: giờ **302 về trang chủ store** (HTML), không dùng được |
| ITAD lookup / prices / history như OpenAPI | ✅ Đúng, thêm vài chi tiết ở mục 4 |
| IGDB `external_games`, `aggregated_rating` `[GĐ]` | ⏸️ **Chưa kiểm tra – chưa có key Twitch.** Collector IGDB tự bỏ qua, ghi cảnh báo |
| SteamSpy: owners dạng khoảng, có positive/negative | ✅ Đúng; `request=all` trả 1.000 app/trang, **không có `type` và ngày phát hành** |

## 1. Steam Web API – `GetNumberOfCurrentPlayers`

- URL: `https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=<id>&key=<key>`
- Thành công: HTTP 200, `{"response": {"player_count": 628734, "result": 1}}`.
- appid không tồn tại hoặc không có số liệu (vd. 999999999, 1245621): **HTTP 404**, `{"response": {"result": 42}}` → coi là lỗi, **không ghi dòng** (không ghi 0).
- Gọi **không kèm key vẫn trả 200**. Vẫn gửi key để được tính vào hạn mức 100.000 lần/ngày đã xác minh.
- Không có header rate limit. 5 request mất 1,6 s (khoảng cách 0,2 s).
- 1.000 game/giờ = 24.000 lần/ngày, đủ dưới 100.000.

## 2. Steam Store – `appdetails`

- URL: `https://store.steampowered.com/api/appdetails?appids=<id>&cc=us&l=english`
- Dạng: `{"<appid>": {"success": true, "data": {...}}}`. appid không tồn tại: HTTP 200, `{"<appid>": {"success": false}}`.
- `[GĐ]` các trường: **xác nhận** có `type`, `genres[{id, description}]`, `platforms{windows, mac, linux}`, `release_date{coming_soon, date}`, `is_free`, `categories`, `developers`, `publishers`, `header_image`, `short_description`, `recommendations`.
  - `price_overview{currency, initial, final, discount_percent, final_formatted}`: giá **tính bằng cent**. **Không có** với game miễn phí (730, 570) → dùng `is_free`.
  - `metacritic{score, url}`: **có thể thiếu** (730 không có).
  - `release_date.date` là chuỗi tiếng Anh dạng `"Dec 9, 2020"` → staging phải parse, không parse được → null.
  - `type`: `game` / `dlc` (đã thử DLC 2778580 → `type = "dlc"`, có thêm `fullgame{appid, name}`). Dùng để loại DLC khi chọn game.
- **Nhiều appid trong 1 request → HTTP 400.** Ngoại lệ: `filters=price_overview` cho phép nhiều appid, nhưng game miễn phí trả `"data": []` (mảng rỗng, không phải object) → staging phải xử lý cả hai kiểu.
- Không gặp giới hạn trong ~15 request cách nhau 1,5 s; giới hạn ~200 request / 5 phút `[CĐ]` **chưa kiểm chứng được** (không thử vượt để tránh bị chặn IP). Giữ `min_interval_seconds: 1.5`.

## 3. Steam Reviews – `IUserReviewsService/GetAppReviews/v1` ⚠️

- URL đúng: `https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/?appid=<id>&num_per_page=0&languages[0]=all&filter=all&review_type=all&purchase_type=all&key=<key>`
- Có `query_summary{num_reviews, review_score, review_score_desc, total_positive, total_negative, total_reviews}`, cùng `reviews[]`, `cursor`, `day_range_used`, `total_matching`. Không cần key (vẫn 200 khi không có key).
- **Khác dự kiến 1: tham số ngôn ngữ.** `language=all` **bị bỏ qua**, số liệu chỉ tính tiếng Anh. Phải dùng mảng `languages[0]=all`. Ví dụ Stardew: `language=all` → 399.133; `languages[0]=all` → 910.375.
- `num_per_page=0` vẫn trả 20 review (không bỏ được phần thân).
- **Khác dự kiến 2: tổng không khớp trang store.**

  | appid | API `languages[0]=all` | API tiếng Anh | Trang store (tiếng Anh) | SteamSpy positive+negative |
  |---|---|---|---|---|
  | 570 Dota 2 | **14.393** | 6.125 | **850.079** | 2.850.467 |
  | 730 CS2 | 5.383.757 | 1.538.067 | 2.660.580 | 10.029.853 |
  | 1091500 | 919.824 | – | – | 920.446 |
  | 1245620 | 843.213 | – | – | 843.602 |
  | 413150 | 910.375 | 399.133 | – | 911.005 |

  Với game "bình thường" (1091500, 1245620, 413150), số API khớp SteamSpy (chênh < 0,1%). Với 2 game của Valve có lịch sử đặc biệt (Dota 2, CS:GO → CS2), API lệch rất xa so với trang store. Nguyên nhân chưa rõ (có thể API chỉ đếm review sau một mốc, hoặc loại review "off-topic").

  **Cập nhật Phiên 2 – đã tìm ra nguyên nhân:** `purchase_type` là **enum số**, không phải chuỗi. 0 = mua trên Steam (mặc định; mọi chuỗi như `all` đều bị coi là 0), 1 = tất cả, 2 = ngoài Steam (key, miễn phí). Trang store (và `GetItems`) đếm **0** cho game thường, đếm **1** cho game có `reviews.counts_all_purchases = true` (F2P: Dota 2, CS2, Apex, Warframe…). Ví dụ Dota 2: 0 → 14.393; 1 → 2.849.774 (≈ GetItems 2.850.896). Stardew: 0 → 910.380 (≈ GetItems 911.086); 1 → 1.057.544. Trước khi sửa có 142/1.000 game (toàn F2P) lệch > 92%.
- Giới hạn thực tế `[GĐ]`: chưa thấy; 5 request trong 4,6 s không bị chặn. Không có header rate limit.
- **Đã chốt (e) – D-040:** xem cuối file.

## 4. IsThereAnyDeal

- Lookup `POST https://api.isthereanydeal.com/lookup/id/shop/61/v1`, body `["app/730", ...]` → `{"app/730": "<uuid>", ...}`. **Không cần key: xác nhận.** 5/5 game đều khớp.
- Giá hiện tại `POST /games/prices/v3?country=US&shops=61` (cần key; không key → **403** `{"reason_phrase": "Missing api key"}`).
  - Mỗi game: `id`, `historyLow{all, y1, m3}` (mỗi cái `{amount, amountInt, currency}` hoặc `null`), `deals[]` với `shop{id,name}`, `price`, `regular`, `cut`, `voucher`, `storeLow`, `flag`, `drm`, `platforms`, `timestamp`, `expiry`, `url`. **Xác nhận** đúng OpenAPI.
  - Game miễn phí: deal có `price.amountInt = 0`; `historyLow.y1`, `m3` = `null`.
  - Thứ tự phần tử trả về **không theo thứ tự id gửi lên** → ghép theo `id`.
- Lịch sử `GET /games/history/v2?id=<uuid>&country=US&shops=61&since=<ISO>`:
  - Trả mảng `{timestamp, shop{id,name}, deal{price, regular, cut}}`, **sắp xếp mới → cũ**.
  - Không truyền `since` → chỉ ~3 tháng (1091500: 7 bản ghi, cũ nhất 15/09/2026). **Xác nhận.**
  - `since` = 2 năm → 1091500: 38 bản ghi. **Phần tử cuối có `timestamp` đúng bằng `since`** = trạng thái giá tại mốc đó (không phải một lần đổi giá thật) → khi dựng SCD2 coi đây là giá trị mở đầu.
  - Timestamp có offset (`+01:00`/`+02:00`), không phải UTC → staging phải chuyển sang UTC.
  - Game miễn phí (730, 570): chỉ 1 bản ghi (mốc `since`).
- Không có header rate limit trong response; 1.000 request / 5 phút theo tài liệu, chưa chạm.

## 5. SteamSpy

- `https://steamspy.com/api.php?request=appdetails&appid=<id>`: `appid, name, developer, publisher, score_rank, positive, negative, userscore, owners, average_forever, average_2weeks, median_forever, median_2weeks, price, initialprice, discount, ccu, languages, genre, tags{tag: votes}`.
  - `owners` dạng chuỗi khoảng `"20,000,000 .. 50,000,000"` → ước tính. **Xác nhận.**
  - `price`, `initialprice` là **chuỗi** cent (`"5999"`).
  - Tên có thể cũ (730 vẫn là "Counter-Strike: Global Offensive") → dùng tên từ Steam.
  - 5 request mất 4,3 s (khoảng cách 1 s), không bị chặn.
- `request=all&page=N`: 1.000 app/trang, mỗi app có các trường như trên **trừ** `languages`, `genre`, `tags`. **Không có `type` và ngày phát hành** → phải xác nhận bằng appdetails khi chọn game. Giới hạn 1 request/phút `[CĐ]`: giữ nguyên.

## 5b. Bổ sung: Steam `IStoreService/GetAppList` + `IStoreBrowseService/GetItems` (ngoài kế hoạch)

Tìm thấy khi làm bước chọn game; đều là Steam Web API chính thức, dùng `STEAM_API_KEY`. Fixture: `steam_app_list.json`, `steam_store_items.json`.

- `GET /IStoreService/GetAppList/v1/?include_games=true&include_dlc=false&include_software=false&max_results=50000&last_appid=<n>` → `{apps[{appid, name, last_modified, price_change_number}], have_more_results, last_appid}`. Lọc sẵn theo loại app; tối đa 50.000 app/trang.
- `GET /IStoreBrowseService/GetItems/v1/?input_json={"ids":[{"appid":..}..],"context":{"language":"english","country_code":"US"},"data_request":{"include_release":true,"include_reviews":true}}` → `store_items[]`, **nhiều app trong 1 request** (đang dùng lô 100):
  - `success` (1 = có, 15 = không tồn tại), `visible`, `name`, `type` (**0 = game, 4 = DLC, 6 = software**; Wallpaper Engine là 6), `is_free`.
  - `release.steam_release_date` (unix time, UTC), có khi có `original_steam_release_date`.
  - `reviews.summary_filtered{review_count, percent_positive, review_score, review_score_label}` – **khớp SteamSpy và tổng trên trang store** (Dota 2: 2.850.896; CS2: 10.031.080); `reviews.summary_language_specific` = số tiếng Anh (khớp trang store: Dota 2 850.066). Chỉ có `percent_positive` làm tròn, **không** có số positive/negative chính xác.
- Dùng cho `bootstrap_tracked_games` thay cho SteamSpy `request=all` (≈ 90 trang × 1 phút) + appdetails từng game: cả bước chọn game chạy trong vài phút.

### Kết quả chọn game (`dbt/seeds/tracked_games.csv`, 17/12/2026)

- 208.380 app loại game → 162.123 ứng viên (game, còn trên store, đã phát hành, có review).
- `top_reviews`: 800 game, ít nhất **27.729** review.
- `new_release`: 1.505 game phát hành từ 17/12/2025 có ≥ 500 review → lấy 200 game nhiều review nhất, ít nhất **4.516** review. Ngưỡng 500 chỉ là sàn; thực tế cắt ở 4.516.
- "Ngày phát hành" = `steam_release_date`. Game rời Early Access lấy ngày bản 1.0 (vd. GROUND BRANCH, H3VR) → được tính là game mới.
- Loại thủ công: SteamVR (250820, Steam xếp `type = 0` nhưng là công cụ) – `EXCLUDE_APPIDS` trong flow.
- **Giới hạn quan sát được:** `GetItems` chạy 8 luồng song song → HTTP 429 liên tục (không có `Retry-After`). Tuần tự (~2–3 s/lô 100 app) không bị chặn. 2.084 lô ≈ 100 phút nếu chạy từ đầu; flow dùng lại response đã có trong `raw.api_response` cùng ngày nên chạy lại chỉ gọi phần còn thiếu.

## 6. IGDB

Chưa có `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET`. `clients.igdb_available()` ghi cảnh báo và trả `False`; các nguồn khác vẫn chạy. Các điểm `[GĐ]` của IGDB để lại Phiên 4.

## Hệ quả cho thiết kế (không đổi gì khi chưa được duyệt)

1. Collector review phải dùng `languages[0]=all` (đây là sửa tham số, không đổi thiết kế).
2. appdetails gọi 1 game / request (~1,5 s → 1.000 game ≈ 25 phút/ngày). Giá hằng ngày có thể dùng `filters=price_overview` với nhiều appid để giảm số request – để Phiên 2 cân nhắc.
3. Chọn game: dùng `GetAppList` + `GetItems` (mục 5b) thay cho SteamSpy `request=all` + appdetails như gợi ý ban đầu. Cùng quy tắc D-019; chỉ đổi nguồn ứng viên vì nhanh hơn nhiều và tổng review lấy thẳng từ Steam.

## Quyết định nguồn review (D-040, chốt 17/12/2026: phương án e)

**Nguồn tổng review cho `core.fact_review_snapshot`:** API mới lệch nặng với Dota 2 / CS2. Các lựa chọn:
- (a) Dùng `GetAppReviews` với `languages[0]=all` và chấp nhận lệch ở vài game của Valve (ghi chú trong `metric_catalog`).
- (b) Dùng SteamSpy `positive/negative` làm nguồn chính (khớp hơn với Dota 2, nhưng cập nhật chậm và là bên thứ ba).
- (c) Lưu cả hai, `core` ưu tiên Steam, so sánh trong `source_status`.
- (d) Dùng `IStoreBrowseService/GetItems` (`summary_filtered.review_count` + `percent_positive`, lô 100 game/request, khớp trang store), suy ra positive ≈ count × percent/100. Nhược điểm: positive/negative chỉ là ước tính từ % làm tròn → test `positive + negative = total` phải đổi cách hiểu.
- (e) Kết hợp: tổng từ GetItems (d), còn `GetAppReviews` (`languages[0]=all`) cho positive/negative chính xác ở các game không bị lệch.

**Đã chọn (e).** Cho Phiên 2:
- Collector `steam_reviews` gọi 2 endpoint, lưu raw riêng: `GetItems` (lô 100 game, `include_reviews=true`) → `endpoint=store_items`; `GetAppReviews` (`languages[0]=all`, `num_per_page=0`, `filter=all`, `review_type=all`, `purchase_type=all`) → `endpoint=app_reviews`.
- `core.fact_review_snapshot`: `total_reviews`, `review_score`, % tích cực lấy từ `GetItems`; `total_positive`, `total_negative` từ `GetAppReviews`.
- `GetAppReviews` gọi với `purchase_type` = 1 nếu `GetItems` báo `counts_all_purchases`, ngược lại 0 → positive + negative khớp tổng của store.
- Test `positive + negative = total` áp cho số từ `GetAppReviews` (error); so với tổng `GetItems` chỉ cảnh báo (warn) khi lệch > 5%.

## Kết quả Phiên 2 (17/12/2026, 1.000 game)

| Bước | Request | Lỗi | Thời gian |
|---|---|---|---|
| Store (appdetails, 1,5 s/request) | 1.000 | 0 (không 429) | ~29 phút |
| Reviews (10 lô GetItems + 1.000 GetAppReviews) | 1.010 | 0 | ~17 phút |
| ITAD (lookup + 5 lô giá + 1.000 lịch sử 2 năm) | 1.007 | 0 | ~5 phút |
| `dbt build` (72 node) | – | 0 lỗi, 1 cảnh báo | ~14 s |

- **Tỷ lệ ghép ITAD: 1.000/1.000 (100%)**, tất cả bằng `lookup` theo appid (confidence 1.0). Chưa cần seed thủ công hay ghép theo tên.
- `core.fact_price_history`: 21.986 dòng SCD2 cho 995 game (~33 khoảng giá/game). 5 game không có giá: đã bị gỡ/thay bản khác (FIFA 22, Horizon Zero Dawn CE, Ori and the Blind Forest, Touhou…) hoặc là app "hub" (Call of Duty®). Mọi khoảng < 1 ngày (138) đến từ chính log ITAD (flash sale), không phải do 2 nguồn lệch nhau. Giá Steam vs ITAD cùng ngày khác nhau ở 12/808 game (lệch thời điểm bắt đầu sale).
- Review: sau khi sửa `purchase_type`, chỉ 1/1.000 game lệch > 5% giữa tổng GetItems và positive+negative GetAppReviews (game mới, review tăng nhanh giữa 2 lần gọi) → test `warn`.
- `core` dựng bằng dbt có contract: 98/98 cột khớp tên, kiểu, nullability, thứ tự với `infra/db/02_core_tables.sql` (so trên DB dựng từ file gốc).
- Dung lượng: raw tăng ~12 MB/ngày trong Postgres (appdetails ~9 MB, reviews ~2 MB) + vài MB file gz → ~5–6 GB/năm.
