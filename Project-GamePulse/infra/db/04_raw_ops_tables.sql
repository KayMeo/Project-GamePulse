-- =============================================================================
-- 04_raw_ops_tables.sql – schema raw và ops (phần Data dùng; App chỉ đọc ops qua marts)
-- =============================================================================

CREATE TABLE raw.api_response (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source      text NOT NULL,
    endpoint    text NOT NULL,
    request_key text NOT NULL,                          -- vd. steam appid
    params      jsonb,
    http_status smallint NOT NULL,
    payload     jsonb,
    s3_key      text NOT NULL,
    fetched_at  timestamptz NOT NULL,
    run_id      uuid NOT NULL
);
CREATE INDEX ix_raw_lookup ON raw.api_response (source, endpoint, request_key, fetched_at DESC);

CREATE TABLE ops.pipeline_run (
    run_id          uuid PRIMARY KEY,
    flow_name       text NOT NULL,
    source          text,
    started_at      timestamptz NOT NULL,
    finished_at     timestamptz,
    status          text NOT NULL CHECK (status IN ('running', 'success', 'success_with_errors', 'failed')),
    records_fetched integer,
    records_loaded  integer,
    error_count     integer NOT NULL DEFAULT 0,
    error_sample    text
);
CREATE INDEX ON ops.pipeline_run (flow_name, started_at DESC);

CREATE TABLE ops.data_quality_result (
    check_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id      uuid,
    model       text NOT NULL,
    check_name  text NOT NULL,
    status      text NOT NULL CHECK (status IN ('pass', 'warn', 'fail')),
    failed_rows integer,
    checked_at  timestamptz NOT NULL DEFAULT now()
);
