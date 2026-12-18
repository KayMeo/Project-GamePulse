# GamePulse — Data Handoff

Companion to `DEPLOYMENT_HANDOFF.md`, section 3 (Data team responsibilities).

## 1. Summary

The initial database dump is ready and verified. It is delivered outside Git.

- Both dump formats were restored into a scratch database using the procedure in section 4. Row counts, ownership, grants and default privileges matched the source exactly.
- `dbt build` on the restored database passed: 150 pass, 1 known warning, 0 errors. The raw data in the dump is enough for dbt to rebuild every model.
- API usage stays within every documented quota. The pipeline is safe to enable on AWS under the conditions in section 6.

## 2. Dump

| Item | Value |
|---|---|
| Source server | PostgreSQL 18.4 (Windows, local) |
| Dumped by | `pg_dump` 18.4 |
| Snapshot time | 2026-12-18 10:22 UTC |
| Included schemas | `raw`, `staging`, `core`, `marts`, `ops` |
| Excluded schemas | `admin` (created by `infra/db/06_admin.sql`; Admin data is provisioned by DevOps) |
| Data size on disk | 211 MB (`raw` 124 MB, `marts` 77 MB, `core` 9.5 MB, `ops` 0.5 MB, `staging` 0.1 MB) |

Files are delivered separately and are never committed:

| File | Format | Size | SHA256 |
|---|---|---:|---|
| `gamepulse_data_2026-12-18.dump` | Custom (`pg_dump -Fc -Z 9`), for `pg_restore` | 55.5 MB | `6866526b70b2946a3f172dd56c7b027358a258184c08310a7a39861edd8bd97a` |
| `gamepulse_data_2026-12-18.sql.gz` | Plain SQL, gzip | 55.6 MB | `632ea32cb22ef918b75064c514c602989c52f20ef3efb983c9d6efc0dcabca39` |
| `gamepulse_data_2026-12-18.sql` | Plain SQL (uncompressed copy of the above) | 416 MB | `92d53cc8628907370dc9e1739bba995ace03d6a801e04c53a4582511faa5bb28` |

A `SHA256SUMS` file is delivered with the dumps. Check it before restoring (`sha256sum -c SHA256SUMS`).

### Format notes

- **Custom format** keeps the original owners and ACLs. Restore it with `--no-owner --role=pipeline` (section 4) so the procedure does not depend on the name of the RDS master user. You need `pg_restore` **18** to read it. A version 18 client can restore into an RDS server running PostgreSQL 16, 17 or 18.
- **Plain SQL** was dumped with `--no-owner`. It includes the GRANT statements and `ALTER DEFAULT PRIVILEGES`. The only PostgreSQL 17+ statement, `SET transaction_timeout = 0`, was commented out, so the file also loads into PostgreSQL 16. The file starts with the `\restrict` meta-command, which needs psql 16.10+, 17.6+ or 18.
- No dumped object uses syntax newer than PostgreSQL 16. NOT NULL constraints appear as `CONSTRAINT <name> NOT NULL`, which PostgreSQL 16 accepts.
- Some dumped indexes rely on extension `pg_trgm`, which `infra/db/01_schemas_extensions.sql` creates. Run the migrations first.

### What the dump contains

| Schema | Content | Rows |
|---|---|---:|
| `raw` | `api_response`: every API response with its JSON payload. dbt reads `raw` only. | 34,567 |
| `staging` | 3 tables (dbt seeds: `tracked_games`, `metric_catalog`, `manual_game_mapping`) and 10 dbt views | 1,000 / 35 / 0 |
| `core` | 17 tables. The largest are `fact_player_snapshot` 24,005, `fact_price_history` 22,615, `bridge_game_genre` 2,899, `fact_review_snapshot` 2,000, `dim_game` 1,000 | 59,301 in total |
| `marts` | 10 tables and the view `source_status` (a view, as on `integration`). The largest are `game_daily_price` 638,057, `game_daily_players` 2,000, `game_summary` 1,000 | 641,251 in total |
| `ops` | `pipeline_run` 75, `data_quality_result` 2,090 (history from the local runs) | 2,165 |

The local raw archive (`data/raw/`, about 50 MB of JSON files) is not needed to restore the database: the same payloads are in `raw.api_response`. It can be copied to the S3 raw bucket later if an archive is wanted.

## 3. Data coverage

| Area | Coverage |
|---|---|
| Tracked games | 1,000 (seed `dbt/seeds/tracked_games.csv`; `admin.tracked_game` is empty, so the pipeline falls back to the seed) |
| Player snapshots | Hourly, 1,000 games, from **2026-12-17 11:00 UTC** to **2026-12-18 10:00 UTC**: 24 consecutive full hours with no missing hour. 5 test games also have a snapshot at 2026-12-17 09:00. The 10:00 hour on that day has no data because collection had not started yet. |
| Daily players (`marts.game_daily_players`) | 2026-12-17 and 2026-12-18 (partial days). Coverage ratio 0.54 and 0.42 |
| Prices | Steam via IsThereAnyDeal. History from **2024-02-11** (2-year backfill) to 2026-12-18. 995 of 1,000 games have a current price. |
| Reviews | Daily snapshots on 2026-12-17 and 2026-12-18, 1,000 games |
| Critic score | 417 of 1,000 games (Steam metacritic field) |
| Not collected yet (Phase 4) | IGDB (console platforms), tags, SteamSpy owners. These tables exist but are empty. |

### Metrics that still return `insufficientData`

These dates assume hourly and daily collection continue without gaps. A gap between this dump and the start of the AWS pipeline delays them (section 7).

| Metric | Column | Requirement | Earliest date with a value |
|---|---|---|---|
| Player growth 7d (M-P05) | `game_summary.player_growth_7d` | 14 days since the first snapshot | 2026-12-31, about 11:00 UTC |
| Trending game (M-M08) | derived from M-P05 | 14 days | 2026-12-31 |
| Genre growth 7d (M-M04) | `genre_daily_trends.growth_7d` | 14 daily rows | 2026-12-30 |
| Review velocity (M-R05) | `game_summary.review_velocity_7d` | Review snapshot from 7 days earlier | 2026-12-24, after the 01:00 UTC daily run |
| Avg players 7d (M-P04) | `game_summary.avg_players_7d` | 7 days | Returned already, but averaged over less than 7 days until 2026-12-24 |

These columns are `null` for reasons other than time:

- `store_price_gap.avg_gap_pct`: only the Steam store is tracked.
- `owners_*`: SteamSpy, Phase 4.

## 4. Restore order on RDS

Stop any running Pipeline container first. Run the commands from a host that can reach RDS, using PostgreSQL 18 client tools, as the RDS master user (`<master>` below).

```bash
export PGHOST=<rds-endpoint> PGPORT=5432 PGDATABASE=gamepulse PGUSER=<master> PGSSLMODE=require
# PGPASSWORD comes from your secret store; never put it on the command line.

# 0. Verify the files
sha256sum -c SHA256SUMS

# 1. Migrations: schemas, pg_trgm, contract tables, roles + grants, admin schema
#    (set production passwords for the roles in 05/06 as DevOps already plans to)
for f in infra/db/0*.sql; do psql -v ON_ERROR_STOP=1 -f "$f"; done

# 2. Let the master user act as pipeline (needed on RDS to create objects owned by pipeline),
#    and allow pipeline to create the data schemas during the restore
psql -v ON_ERROR_STOP=1 -c "GRANT pipeline TO CURRENT_USER;" \
                        -c "GRANT CREATE ON DATABASE gamepulse TO pipeline;"

# 3. Replace the contract tables created by 02/03/04 with the dumped data.
#    The dump has no physical foreign keys, so do not use pg_restore --clean.
#    No admin table references these schemas, so the admin schema is not affected.
psql -v ON_ERROR_STOP=1 -c "DROP SCHEMA raw, staging, core, marts, ops CASCADE;"

# 4a. Restore (custom format, recommended)
pg_restore --no-owner --role=pipeline --exit-on-error -d gamepulse gamepulse_data_2026-12-18.dump

# 4b. Or restore the plain SQL (e.g. if a PostgreSQL 18 pg_restore is not available)
gunzip -c gamepulse_data_2026-12-18.sql.gz \
  | psql -v ON_ERROR_STOP=1 -c "SET ROLE pipeline" -f -

# 5. Remove the temporary privilege
psql -v ON_ERROR_STOP=1 -c "REVOKE CREATE ON DATABASE gamepulse FROM pipeline;"
```

Each restore took about 20 seconds locally.

### Verify

```sql
-- Row counts (expected values: section 2)
SELECT 'raw.api_response', count(*) FROM raw.api_response
UNION ALL SELECT 'core.dim_game', count(*) FROM core.dim_game                       -- 1000
UNION ALL SELECT 'core.fact_player_snapshot', count(*) FROM core.fact_player_snapshot -- 24005
UNION ALL SELECT 'marts.game_summary', count(*) FROM marts.game_summary             -- 1000
UNION ALL SELECT 'marts.game_daily_price', count(*) FROM marts.game_daily_price;    -- 638057

-- Ownership: every table and view in the 5 schemas must belong to pipeline
SELECT schemaname, tableowner, count(*) FROM pg_tables
WHERE schemaname IN ('raw','staging','core','marts','ops') GROUP BY 1, 2;

-- Service access
SELECT has_table_privilege('catalog_ro',   'marts.game_summary', 'SELECT'),  -- true
       has_table_privilege('analytics_ro', 'ops.pipeline_run',   'SELECT'),  -- true
       has_table_privilege('admin_svc',    'ops.pipeline_run',   'SELECT'),  -- true
       has_table_privilege('catalog_ro',   'raw.api_response',   'SELECT');  -- false
```

Then check `GET /health` on Catalog, Analytics and Admin, and call one endpoint of each.

### Grants

You do not need to grant anything by hand. The dump carries the schema and table grants for `catalog_ro`, `analytics_ro` and `admin_svc`. It also carries the `ALTER DEFAULT PRIVILEGES FOR ROLE pipeline` rules, so tables that dbt creates later stay readable by the services. If a check above fails, re-run `infra/db/05_roles_grants.sql` and `06_admin.sql`, skipping their `CREATE ROLE` lines.

## 5. API quotas and schedule

Measured from `raw.api_response`, `ops.pipeline_run` and the pipeline logs (2026-12-17 to 2026-12-18). Limits come from `pipeline/src/gamepulse_pipeline/config/sources.yaml`.

| Source | Requests per day | Limit | Peak rate (client limiter) | HTTP 429 in scheduled runs | Headroom |
|---|---:|---|---|---|---|
| Steam Web API (`GetNumberOfCurrentPlayers` 24,000, `IStoreBrowseService/GetItems` 10, `IUserReviewsService/GetAppReviews` 1,000) | ~25,010 | 100,000 / day | 5 req/s (0.2 s interval) | 0 | ~75% of the daily quota |
| Steam Store (`appdetails`) | 1,000 | ~200 per 5 min per IP (community figure) | 1 req / 1.5 s = 200 per 5 min | 0 | Daily volume is small. The burst rate sits at the community limit by design, so a second scheduler would cause 429s. |
| IsThereAnyDeal (`history` 1,000, `prices` 5, `lookup` new games only) | ~1,005 | 1,000 per 5 min | 1,000 per rolling 5 min | 1 per daily run, at the window boundary; retried successfully after `Retry-After` | No daily limit. The run uses the full 5-minute window for about 5 minutes. |

The only large burst of 429s (about 2,000, Steam Web API) came from the one-off local `bootstrap_tracked_games` job on 2026-12-17, which ran 8 parallel workers. That job is not scheduled and must not run during deployment.

### Schedule (UTC, APScheduler, one worker thread)

| Job | When | Typical duration |
|---|---|---|
| `ingest_players_hourly` | Every hour at :05 | ~3.5 min |
| `transform_hourly` (`dbt build --select +tag:hourly`) | Every hour at :20 | ~25 s |
| `daily_pipeline`: store, then reviews, then ITAD, then `dbt build`, then dump | 01:00 | store ~25 min, reviews ~17 min, ITAD ~5 min, dbt ~22 s |
| `retry_worker` (`admin.retry_request`) | Every 30 s | — |

### Collection readiness

The pipeline is safe to enable on AWS when all of these hold:

- Only one scheduler runs (section 7).
- `STEAM_API_KEY` and `ITAD_API_KEY` are set. Twitch/IGDB keys may stay empty: that collector is skipped with a warning.
- The database has been restored and verified (section 4).

No initial full collection is needed. The scheduler starts from the restored state, and ITAD continues incrementally from the last fetch.

## 6. Pipeline environment variables

Names only; values go in `.env.prod` / the secret store.

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL_PIPELINE` | Yes | User `pipeline`, `sslmode=require`. dbt derives its connection from it. |
| `DBT_TARGET` | Yes | `prod` (already set in `docker-compose.prod.yml`) |
| `STEAM_API_KEY` | Yes | Steam Web API |
| `ITAD_API_KEY` | Yes | IsThereAnyDeal |
| `RAW_STORAGE` | Yes | `s3` recommended in production (Compose default is `local`, which writes into the `pipeline_data` volume) |
| `S3_BUCKET` | When `RAW_STORAGE=s3` | Raw archive and daily dumps |
| `AWS_REGION` | When `RAW_STORAGE=s3` | `us-east-1` |
| `LOCAL_RAW_DIR` | No | Set by Compose to `/app/data/raw` |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | No | IGDB (Phase 4). The collector is skipped when they are empty. |
| `PG_DUMP_PATH` | No | Leave empty in the container: `pg_dump` from `postgresql-client-16` is on `PATH` |

**Daily dump step on RDS.** The pipeline image ships `postgresql-client-16`. `pg_dump` 16 refuses to dump a server with a newer major version, so on RDS PostgreSQL 17 or 18 the last step of the daily job (`dump_core_marts`) will fail. The step is isolated: collection and dbt are not affected. Either install the matching client version in the image or rely on RDS snapshots.

## 7. Operational notes

- **Run only one scheduler.** Two schedulers double the Steam Store and ITAD burst rates (both are already at the limit) and write duplicate observations.
- **Local scheduler.** It is still running on the Data machine and writing to the local database, not to RDS. Stop it only after the AWS pipeline has completed at least one hourly cycle (players, then `transform_hourly`) and one daily run successfully. Until then, keep it as the fallback.
- **Gap between dump and AWS start.** Player counts are point-in-time snapshots. Any hour between this dump (2026-12-18 10:22 UTC) and the first AWS `ingest_players_hourly` run is lost for good. It is not backfilled and not interpolated (rule 8). Prices and reviews catch up on the next daily run. To shorten the gap, the Data team can produce a fresh dump with the same commands right before the restore. Ask on the day; the procedure in section 4 is unchanged.
- **Before any later restore**, stop the Pipeline container (as `DEPLOYMENT_HANDOFF.md` section 5 requires).
- **Known dbt warning:** `assert_review_snapshot_consistent` (2 of 1,000 games: Steam's two review endpoints disagree slightly). It is a warning, not a failure.
- **`marts.source_status`** is a view, as on `integration`. The dump matches that definition.
