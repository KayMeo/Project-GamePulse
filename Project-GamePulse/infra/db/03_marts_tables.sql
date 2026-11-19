-- =============================================================================
-- 03_marts_tables.sql – schema marts (theo claude/09-metrics-dashboard.md v2, mục 4)
--
-- ĐÂY LÀ HỢP ĐỒNG GIỮA PHẦN DATA VÀ PHẦN APP.
--   - Thêm cột: thoải mái.
--   - Đổi tên / xoá cột / đổi kiểu: thay đổi phá vỡ → báo trước.
-- Trên production các bảng này do dbt tạo; tên cột và kiểu phải giữ đúng như dưới.
-- Cột có thể NULL khi chưa đủ dữ liệu (vd. growth_7d cần 14 ngày).
-- =============================================================================

-- 1 dòng / game. Nguồn chính cho Discovery, Game Detail, Compare.
CREATE TABLE marts.game_summary (
    game_id               bigint PRIMARY KEY,
    steam_appid           integer NOT NULL UNIQUE,
    name                  text NOT NULL,
    slug                  text NOT NULL UNIQUE,
    release_date          date,
    is_free               boolean NOT NULL,
    header_image_url      text,
    tracking_group        text NOT NULL,
    genres_steam          text[] NOT NULL DEFAULT '{}',
    genres_igdb           text[] NOT NULL DEFAULT '{}',
    developers            text[] NOT NULL DEFAULT '{}',
    publishers            text[] NOT NULL DEFAULT '{}',
    supports_windows      boolean,
    supports_mac          boolean,
    supports_linux        boolean,
    consoles              text[] NOT NULL DEFAULT '{}',
    -- Giá (Provided / Derived)
    currency              char(3),
    current_price         numeric(10, 2),
    regular_price         numeric(10, 2),
    discount_pct          smallint,
    historical_low        numeric(10, 2),
    is_at_historical_low  boolean,
    best_store            text,
    best_store_price      numeric(10, 2),
    -- Người chơi (Provided / Derived)
    current_players       integer,
    avg_players_24h       numeric(12, 2),
    peak_players_24h      integer,
    avg_players_7d        numeric(12, 2),
    player_growth_7d      numeric(8, 4),                -- tỷ lệ, vd. 0.1250 = +12,5%; NULL nếu < 14 ngày
    -- Đánh giá (Provided / Derived)
    review_total          integer,
    review_positive       integer,
    review_negative       integer,
    review_positive_ratio numeric(5, 4),                -- 0..1
    review_wilson_score   numeric(5, 4),                -- 0..1, dùng để xếp hạng
    review_score_desc     text,
    review_velocity_7d    numeric(10, 2),               -- review mới / ngày, trung bình 7 ngày
    critic_score          numeric(5, 2),
    critic_score_source   text,
    -- Ước tính (Estimated – SteamSpy)
    owners_min            bigint,
    owners_max            bigint,
    data_as_of            timestamptz NOT NULL
);
CREATE INDEX ix_gs_name_trgm      ON marts.game_summary USING gin (name gin_trgm_ops);
CREATE INDEX ix_gs_genres_steam   ON marts.game_summary USING gin (genres_steam);
CREATE INDEX ix_gs_current_price  ON marts.game_summary (current_price);
CREATE INDEX ix_gs_current_players ON marts.game_summary (current_players DESC NULLS LAST);
CREATE INDEX ix_gs_wilson         ON marts.game_summary (review_wilson_score DESC NULLS LAST);
CREATE INDEX ix_gs_discount       ON marts.game_summary (discount_pct DESC NULLS LAST);

-- 1 dòng / game / ngày
CREATE TABLE marts.game_daily_players (
    game_id        bigint NOT NULL,
    date           date NOT NULL,
    avg_players    numeric(12, 2),
    peak_players   integer,
    min_players    integer,
    snapshot_count smallint NOT NULL,                   -- số giờ có dữ liệu (tối đa 24)
    coverage_ratio numeric(5, 4) NOT NULL,              -- snapshot_count / 24
    PRIMARY KEY (game_id, date)
);

-- 1 dòng / game / store / vùng / ngày (trải từ fact_price_history – dùng vẽ step line)
CREATE TABLE marts.game_daily_price (
    game_id       bigint NOT NULL,
    store_id      bigint NOT NULL,
    store_name    text NOT NULL,
    country_code  char(2) NOT NULL,
    date          date NOT NULL,
    currency      char(3) NOT NULL,
    price         numeric(10, 2) NOT NULL,
    regular_price numeric(10, 2) NOT NULL,
    discount_pct  smallint NOT NULL,
    PRIMARY KEY (game_id, store_id, country_code, date)
);

-- 1 dòng / thể loại / ngày. Game tính đầy đủ vào MỌI thể loại (D-039).
CREATE TABLE marts.genre_daily_trends (
    taxonomy            text NOT NULL,                  -- steam | igdb
    genre_id            bigint NOT NULL,
    genre_name          text NOT NULL,
    date                date NOT NULL,
    games_count         integer NOT NULL,
    player_volume       numeric(14, 2),                 -- tổng avg players/ngày
    player_reach        numeric(5, 4),                  -- 0..1, KHÔNG cộng thành 100%
    median_game_players numeric(12, 2),
    growth_7d           numeric(8, 4),                  -- NULL nếu < 14 ngày
    PRIMARY KEY (taxonomy, genre_id, date)
);

-- 1 dòng / thể loại
CREATE TABLE marts.genre_price_stats (
    taxonomy              text NOT NULL,
    genre_name            text NOT NULL,
    games_count           integer NOT NULL,
    paid_games_count      integer NOT NULL,
    price_min             numeric(10, 2),
    price_p25             numeric(10, 2),
    price_median          numeric(10, 2),
    price_p75             numeric(10, 2),
    price_max             numeric(10, 2),
    on_sale_count         integer NOT NULL,
    avg_discount_on_sale  numeric(5, 2),
    median_positive_ratio numeric(5, 4),
    PRIMARY KEY (taxonomy, genre_name)
);

-- 1 dòng / bucket (histogram giá và mức giảm)
CREATE TABLE marts.price_buckets (
    bucket_type  text NOT NULL CHECK (bucket_type IN ('price', 'discount')),
    bucket_label text NOT NULL,                         -- vd. "$10–20", "50–75%"
    bucket_min   numeric(10, 2) NOT NULL,
    bucket_max   numeric(10, 2),                        -- NULL = không giới hạn trên
    games_count  integer NOT NULL,
    PRIMARY KEY (bucket_type, bucket_label)
);

-- Top N game giảm giá
CREATE TABLE marts.top_discounts (
    rank                  integer PRIMARY KEY,
    game_id               bigint NOT NULL,
    name                  text NOT NULL,
    store_name            text NOT NULL,
    currency              char(3) NOT NULL,
    current_price         numeric(10, 2) NOT NULL,
    regular_price         numeric(10, 2) NOT NULL,
    discount_pct          smallint NOT NULL,
    historical_low        numeric(10, 2),
    is_at_historical_low  boolean,
    review_positive_ratio numeric(5, 4)
);

-- 1 dòng / nền tảng
CREATE TABLE marts.platform_summary (
    platform_code text PRIMARY KEY,
    platform_name text NOT NULL,
    platform_type text NOT NULL,
    games_count   integer NOT NULL,
    share_pct     numeric(5, 2) NOT NULL                -- % trên tổng game theo dõi
);

-- 1 dòng / store
CREATE TABLE marts.store_price_gap (
    store_name               text PRIMARY KEY,
    games_listed             integer NOT NULL,
    games_cheaper_than_steam integer NOT NULL,
    pct_cheaper              numeric(5, 2) NOT NULL,
    avg_gap_pct              numeric(6, 2)
);

-- 1 dòng / nguồn (trang Data Sources)
CREATE TABLE marts.source_status (
    source              text PRIMARY KEY,
    last_success_at     timestamptz,
    freshness_threshold interval NOT NULL,
    status              text NOT NULL CHECK (status IN ('ok', 'stale', 'failing')),
    records_last_run    integer,
    match_rate          numeric(5, 4),
    dq_tests_passed     integer,
    dq_tests_failed     integer
);

-- Danh mục chỉ số (từ dbt seed metric_catalog.csv)
CREATE TABLE marts.metric_catalog (
    metric_code text PRIMARY KEY,                       -- M-P01, M-R04...
    name        text NOT NULL,
    label       text NOT NULL CHECK (label IN ('provided', 'derived', 'estimated')),
    source      text,
    formula     text,
    min_data    text
);
