-- =============================================================================
-- 05_roles_grants.sql – user và quyền (D-027, least privilege)
-- Mật khẩu dưới đây CHỈ dùng cho local. Production đặt mật khẩu riêng, không commit.
-- =============================================================================

CREATE ROLE pipeline     LOGIN PASSWORD 'pipeline_local'     CONNECTION LIMIT 20;
CREATE ROLE catalog_ro   LOGIN PASSWORD 'catalog_local'      CONNECTION LIMIT 10;
CREATE ROLE analytics_ro LOGIN PASSWORD 'analytics_local'    CONNECTION LIMIT 10;

-- pipeline: đọc + ghi mọi schema dữ liệu (collectors, loader, dbt)
GRANT USAGE, CREATE ON SCHEMA raw, staging, core, marts, ops TO pipeline;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA raw, staging, core, marts, ops TO pipeline;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA raw, staging, core, marts, ops TO pipeline;

-- catalog_ro: CHỈ ĐỌC core + marts
GRANT USAGE  ON SCHEMA core, marts TO catalog_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA core, marts TO catalog_ro;

-- analytics_ro: CHỈ ĐỌC marts + ops
GRANT USAGE  ON SCHEMA marts, ops TO analytics_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA marts, ops TO analytics_ro;

-- Chuyển quyền sở hữu mọi bảng/sequence cho pipeline, để dbt (chạy bằng pipeline)
-- có thể thay thế các bảng mẫu này bằng model thật mà không lỗi quyền.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename FROM pg_tables
           WHERE schemaname IN ('raw', 'staging', 'core', 'marts', 'ops') LOOP
    EXECUTE format('ALTER TABLE %I.%I OWNER TO pipeline', r.schemaname, r.tablename);
  END LOOP;
END $$;

-- Bảng tạo SAU NÀY (bởi pipeline/dbt) tự động cấp quyền đọc
ALTER DEFAULT PRIVILEGES FOR ROLE pipeline IN SCHEMA core, marts GRANT SELECT ON TABLES TO catalog_ro;
ALTER DEFAULT PRIVILEGES FOR ROLE pipeline IN SCHEMA marts, ops  GRANT SELECT ON TABLES TO analytics_ro;
