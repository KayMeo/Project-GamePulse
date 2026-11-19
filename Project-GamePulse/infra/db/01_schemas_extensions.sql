-- =============================================================================
-- 01_schemas_extensions.sql
-- GamePulse – mẫu database (chỉ cấu trúc)
-- Chạy bằng user quản trị (postgres) trên database `gamepulse`.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;   -- tìm kiếm tên game (GET /search/suggest)

CREATE SCHEMA IF NOT EXISTS raw;      -- response gốc từ API (pipeline ghi)
CREATE SCHEMA IF NOT EXISTS staging;  -- dbt: làm sạch, ép kiểu (không ai ngoài dbt đọc)
CREATE SCHEMA IF NOT EXISTS core;     -- dbt: thực thể hợp nhất + lịch sử
CREATE SCHEMA IF NOT EXISTS marts;    -- dbt: bảng tổng hợp cho API  <-- HỢP ĐỒNG
CREATE SCHEMA IF NOT EXISTS ops;      -- lịch sử chạy pipeline, kết quả kiểm tra chất lượng

COMMENT ON SCHEMA raw     IS 'Raw API responses. Written by pipeline only.';
COMMENT ON SCHEMA staging IS 'dbt staging views. Internal to dbt.';
COMMENT ON SCHEMA core    IS 'Unified entities and history. Written by dbt.';
COMMENT ON SCHEMA marts   IS 'Aggregated tables served by APIs. Written by dbt. CONTRACT with app services.';
COMMENT ON SCHEMA ops     IS 'Pipeline runs and data quality results. Written by pipeline.';
