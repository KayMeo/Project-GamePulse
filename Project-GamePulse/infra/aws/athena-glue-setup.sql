-- Chạy trong Amazon Athena (region ap-southeast-2).
-- Query result location: s3://gamepulse-data-prod/athena-results/
-- Khớp chính xác key do pipeline ghi:
--   raw/source=<source>/endpoint=<endpoint>/dt=YYYY-MM-DD/run_id=<uuid>/part-0001.ndjson.gz

CREATE DATABASE IF NOT EXISTS gamepulse_raw
COMMENT 'GamePulse raw API responses stored on S3';

-- Dùng Partition Projection để không tốn phí/thời gian chạy Glue Crawler hay MSCK REPAIR.
CREATE EXTERNAL TABLE IF NOT EXISTS gamepulse_raw.api_response (
  request_key string,
  params      string,
  http_status int,
  fetched_at  string,
  payload     string
)
PARTITIONED BY (
  source   string,
  endpoint string,
  dt       string,
  run_id   string
)
ROW FORMAT SERDE 'org.openx.data.jsonserde.JsonSerDe'
WITH SERDEPROPERTIES (
  'ignore.malformed.json' = 'true'
)
STORED AS TEXTFILE
LOCATION 's3://gamepulse-data-prod/raw/'
TBLPROPERTIES (
  'projection.enabled' = 'true',
  'projection.source.type' = 'enum',
  'projection.source.values' = 'steam,steam_store,itad,igdb,steamspy',
  'projection.endpoint.type' = 'injected',
  'projection.dt.type' = 'date',
  'projection.dt.format' = 'yyyy-MM-dd',
  'projection.dt.range' = '2026-01-01,NOW',
  'projection.dt.interval' = '1',
  'projection.dt.interval.unit' = 'DAYS',
  'projection.run_id.type' = 'injected',
  'storage.location.template' = 's3://gamepulse-data-prod/raw/source=${source}/endpoint=${endpoint}/dt=${dt}/run_id=${run_id}/'
);

-- Truy vấn mẫu (bắt buộc filter source, endpoint, dt, run_id khi dùng injected projection):
-- SELECT source, endpoint, dt, http_status, COUNT(*) AS records
-- FROM gamepulse_raw.api_response
-- WHERE source = 'steam'
--   AND endpoint = 'current_players'
--   AND dt = '2026-12-21'
--   AND run_id = '<run-id-tu-ops.pipeline_run>'
-- GROUP BY 1, 2, 3, 4;
