# dbt (Data)

Biến đổi `raw` → `staging` → `core` → `marts`, kèm test chất lượng dữ liệu.

## Lưu ý quan trọng về tên schema

Mặc định dbt ghép tên schema thành `<schema mặc định>_<schema cấu hình>` (vd. `staging_core`). Dự án dùng tên schema cố định `core`, `marts`... nên cần thêm macro `macros/generate_schema_name.sql` để dùng đúng tên cấu hình. Làm việc này trước khi build model đầu tiên.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `models/staging/` | 1 model/endpoint: `stg_steam__players`, `stg_steam__appdetails`, `stg_itad__price_log`, `stg_igdb__games`... |
| `models/intermediate/` | `int_game_source_matching`, `int_price_observations`... |
| `models/core/` | `dim_*`, `bridge_*`, `fact_*` – khớp `infra/db/02_core_tables.sql` |
| `models/marts/` | 11 bảng – **khớp đúng** `infra/db/03_marts_tables.sql` (hợp đồng) |
| `seeds/` | `tracked_games.csv`, `manual_game_mapping.csv`, `metric_catalog.csv` |
| `tests/` | Test tuỳ chỉnh (SCD2 không chồng lấn, 1 dòng current...) |

## Lệnh

```bash
cp profiles.yml.example profiles.yml
dbt seed && dbt build
dbt docs generate && dbt docs serve    # lineage cho báo cáo
```
