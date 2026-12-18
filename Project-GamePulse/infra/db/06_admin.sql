-- =============================================================================
-- 06_admin.sql – schema admin cho Admin Dashboard (services/admin)
-- Service admin đọc core/marts/ops và CHỈ ghi vào schema admin.
-- Pipeline đọc admin.tracked_game, nhận và cập nhật admin.retry_request.
-- Database đã tạo trước đó: chạy riêng file này bằng user postgres (sau 01–05).
-- Chạy lại nhiều lần được; chỉ tạo mới, không sửa bảng hay dữ liệu đã có.
-- =============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS admin;

-- Mật khẩu CHỈ dùng cho local.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'admin_svc') THEN
    CREATE ROLE admin_svc LOGIN PASSWORD 'admin_local' CONNECTION LIMIT 10;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS admin.user_account (
    user_id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username      text NOT NULL UNIQUE,
    password_hash text NOT NULL,                       -- scrypt$<salt>$<hash>
    role          text NOT NULL CHECK (role IN ('viewer', 'operator', 'admin')),
    is_active     boolean NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin.session (
    token_hash text PRIMARY KEY,                       -- sha256 của token, không lưu token gốc
    user_id    bigint NOT NULL REFERENCES admin.user_account (user_id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS admin.retry_request (
    request_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id       uuid NOT NULL,                        -- lần chạy lỗi trong ops.pipeline_run
    flow_name    text NOT NULL,
    source       text,
    requested_by text NOT NULL,
    requested_at timestamptz NOT NULL DEFAULT now(),
    status       text NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'running', 'done', 'failed')),
    started_at   timestamptz,
    finished_at  timestamptz,
    new_run_id   uuid,
    message      text
);
-- Mỗi lần chạy lỗi chỉ có tối đa 1 yêu cầu đang chờ/đang chạy
CREATE UNIQUE INDEX IF NOT EXISTS ux_retry_open ON admin.retry_request (run_id)
    WHERE status IN ('pending', 'running');

CREATE TABLE IF NOT EXISTS admin.tracked_game (
    steam_appid    integer PRIMARY KEY CHECK (steam_appid > 0),
    name           text NOT NULL,
    tracking_group text NOT NULL CHECK (tracking_group IN ('top_reviews', 'new_release')),
    tracked_since  date NOT NULL DEFAULT current_date,
    is_active      boolean NOT NULL DEFAULT true,      -- ngừng theo dõi = false, không xoá
    updated_at     timestamptz NOT NULL DEFAULT now(),
    updated_by     text NOT NULL
);

CREATE TABLE IF NOT EXISTS admin.audit_log (
    audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    at       timestamptz NOT NULL DEFAULT now(),
    username text NOT NULL,
    action   text NOT NULL,
    target   text,
    detail   jsonb
);

-- ---------- Quyền --------------------------------------------------------------
GRANT USAGE ON SCHEMA admin, core, marts, ops TO admin_svc;
GRANT SELECT ON ALL TABLES IN SCHEMA core, marts, ops TO admin_svc;
ALTER DEFAULT PRIVILEGES FOR ROLE pipeline IN SCHEMA core, marts, ops
    GRANT SELECT ON TABLES TO admin_svc;

GRANT SELECT                 ON admin.user_account  TO admin_svc;  -- tạo user bằng CLI (owner)
GRANT SELECT, INSERT, DELETE ON admin.session       TO admin_svc;
GRANT SELECT, INSERT         ON admin.retry_request TO admin_svc;
GRANT SELECT, INSERT, UPDATE ON admin.tracked_game  TO admin_svc;
GRANT SELECT, INSERT         ON admin.audit_log     TO admin_svc;  -- chỉ thêm, không sửa/xoá

GRANT USAGE  ON SCHEMA admin TO pipeline;
GRANT SELECT ON admin.tracked_game, admin.retry_request TO pipeline;
GRANT UPDATE (status, started_at, finished_at, new_run_id, message)
    ON admin.retry_request TO pipeline;

COMMIT;
