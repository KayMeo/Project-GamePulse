-- =============================================================================
-- 02_core_tables.sql – schema core (theo claude/06-database-schema.md v2)
-- Bảng thật trên production sẽ do dbt tạo. File này giúp dev local có cấu trúc
-- giống hệt để dựng API trước. Tên cột và kiểu dữ liệu là HỢP ĐỒNG.
-- Cột truy vết: _source, _loaded_at, _run_id
-- =============================================================================

-- ---------- Dimension ---------------------------------------------------------

CREATE TABLE core.dim_source (
    source_id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code             text NOT NULL UNIQUE,            -- steam | itad | igdb | steamspy
    name             text NOT NULL,
    url              text,
    attribution_text text,
    license_note     text
);

CREATE TABLE core.dim_game (
    game_id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    steam_appid       integer NOT NULL UNIQUE,
    name              text NOT NULL,
    slug              text NOT NULL UNIQUE,
    release_date      date,
    is_free           boolean NOT NULL DEFAULT false,
    is_available      boolean NOT NULL DEFAULT true,  -- false khi bị gỡ khỏi store
    short_description text,
    header_image_url  text,
    tracking_group    text NOT NULL CHECK (tracking_group IN ('top_reviews', 'new_release')),
    tracked_since     date NOT NULL,
    is_active         boolean NOT NULL DEFAULT true,
    _source           text NOT NULL DEFAULT 'steam',
    _loaded_at        timestamptz NOT NULL DEFAULT now(),
    _run_id           uuid
);

CREATE TABLE core.game_source_map (
    game_id        bigint NOT NULL REFERENCES core.dim_game (game_id),
    source         text NOT NULL,                     -- igdb | itad | steamspy
    source_game_id text NOT NULL,
    match_method   text NOT NULL CHECK (match_method IN ('id_link', 'lookup', 'fuzzy_name', 'manual')),
    confidence     numeric(3, 2) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
    matched_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (source, source_game_id)
);
CREATE INDEX ON core.game_source_map (game_id);

CREATE TABLE core.dim_genre (
    genre_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    taxonomy text NOT NULL CHECK (taxonomy IN ('steam', 'igdb')),
    name     text NOT NULL,
    UNIQUE (taxonomy, name)
);

CREATE TABLE core.bridge_game_genre (
    game_id  bigint NOT NULL REFERENCES core.dim_game (game_id),
    genre_id bigint NOT NULL REFERENCES core.dim_genre (genre_id),
    PRIMARY KEY (game_id, genre_id)
);
CREATE INDEX ON core.bridge_game_genre (genre_id);

CREATE TABLE core.dim_tag (
    tag_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name   text NOT NULL UNIQUE
);

CREATE TABLE core.bridge_game_tag (
    game_id       bigint NOT NULL REFERENCES core.dim_game (game_id),
    tag_id        bigint NOT NULL REFERENCES core.dim_tag (tag_id),
    votes         integer,
    snapshot_date date NOT NULL,
    PRIMARY KEY (game_id, tag_id, snapshot_date)
);

CREATE TABLE core.dim_company (
    company_id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name            text NOT NULL,
    igdb_company_id bigint UNIQUE
);

CREATE TABLE core.bridge_game_company (
    game_id    bigint NOT NULL REFERENCES core.dim_game (game_id),
    company_id bigint NOT NULL REFERENCES core.dim_company (company_id),
    role       text NOT NULL CHECK (role IN ('developer', 'publisher')),
    PRIMARY KEY (game_id, company_id, role)
);

CREATE TABLE core.dim_platform (
    platform_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          text NOT NULL UNIQUE,               -- windows | mac | linux | ps5 | xbox_series | switch ...
    name          text NOT NULL,
    platform_type text NOT NULL CHECK (platform_type IN ('pc_os', 'console', 'handheld'))
);

CREATE TABLE core.bridge_game_platform (
    game_id     bigint NOT NULL REFERENCES core.dim_game (game_id),
    platform_id bigint NOT NULL REFERENCES core.dim_platform (platform_id),
    _source     text NOT NULL,
    PRIMARY KEY (game_id, platform_id)
);

CREATE TABLE core.dim_store (
    store_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name         text NOT NULL UNIQUE,                -- Steam | GOG | Epic Games Store ...
    itad_shop_id integer UNIQUE
);

-- ---------- Fact (lịch sử) ----------------------------------------------------

-- 1 game × 1 giờ. Lỗi khi lấy → KHÔNG có dòng (không ghi 0, không nội suy).
CREATE TABLE core.fact_player_snapshot (
    game_id      bigint NOT NULL REFERENCES core.dim_game (game_id),
    observed_at  timestamptz NOT NULL,                -- làm tròn đến giờ, UTC
    player_count integer NOT NULL CHECK (player_count >= 0),
    _source      text NOT NULL DEFAULT 'steam',
    _loaded_at   timestamptz NOT NULL DEFAULT now(),
    _run_id      uuid,
    PRIMARY KEY (game_id, observed_at)
);

-- SCD Type 2: 1 dòng = 1 khoảng thời gian giá không đổi. valid_to NULL = giá hiện tại.
CREATE TABLE core.fact_price_history (
    price_history_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    game_id          bigint NOT NULL REFERENCES core.dim_game (game_id),
    store_id         bigint NOT NULL REFERENCES core.dim_store (store_id),
    country_code     char(2) NOT NULL,                -- US (D-018)
    currency         char(3) NOT NULL,                -- USD
    price            numeric(10, 2) NOT NULL CHECK (price >= 0),
    regular_price    numeric(10, 2) NOT NULL CHECK (regular_price >= 0),
    discount_pct     smallint NOT NULL CHECK (discount_pct BETWEEN 0 AND 100),
    valid_from       timestamptz NOT NULL,
    valid_to         timestamptz,
    is_current       boolean NOT NULL,
    _source          text NOT NULL,                   -- itad | steam
    _loaded_at       timestamptz NOT NULL DEFAULT now(),
    _run_id          uuid,
    CHECK (valid_to IS NULL OR valid_from < valid_to),
    CHECK (is_current = (valid_to IS NULL))
);
-- Đúng 1 dòng hiện tại cho mỗi (game, store, vùng)
CREATE UNIQUE INDEX ux_price_current ON core.fact_price_history (game_id, store_id, country_code) WHERE is_current;
CREATE INDEX ON core.fact_price_history (game_id, store_id, country_code, valid_from);

-- 1 game × 1 ngày
CREATE TABLE core.fact_review_snapshot (
    game_id           bigint NOT NULL REFERENCES core.dim_game (game_id),
    snapshot_date     date NOT NULL,
    total_positive    integer NOT NULL CHECK (total_positive >= 0),
    total_negative    integer NOT NULL CHECK (total_negative >= 0),
    total_reviews     integer NOT NULL CHECK (total_reviews >= 0),
    review_score      smallint,                        -- mã điểm của Steam
    review_score_desc text,                            -- "Very Positive", "Mixed"...
    _source           text NOT NULL DEFAULT 'steam',
    _loaded_at        timestamptz NOT NULL DEFAULT now(),
    _run_id           uuid,
    PRIMARY KEY (game_id, snapshot_date)
);

-- 1 game × nguồn điểm × 1 ngày (phụ thuộc kết quả spike)
CREATE TABLE core.fact_critic_score (
    game_id       bigint NOT NULL REFERENCES core.dim_game (game_id),
    score_source  text NOT NULL CHECK (score_source IN ('steam_metacritic', 'igdb_aggregated')),
    score         numeric(5, 2) NOT NULL,
    score_count   integer,
    snapshot_date date NOT NULL,
    _loaded_at    timestamptz NOT NULL DEFAULT now(),
    _run_id       uuid,
    PRIMARY KEY (game_id, score_source, snapshot_date)
);

-- 1 game × 1 tuần. LUÔN là ước tính (Estimated – SteamSpy)
CREATE TABLE core.fact_owner_estimate (
    game_id       bigint NOT NULL REFERENCES core.dim_game (game_id),
    snapshot_date date NOT NULL,
    owners_min    bigint,
    owners_max    bigint,
    _source       text NOT NULL DEFAULT 'steamspy',
    _loaded_at    timestamptz NOT NULL DEFAULT now(),
    _run_id       uuid,
    PRIMARY KEY (game_id, snapshot_date)
);
