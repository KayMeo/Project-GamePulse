-- SteamSpy owners (ước tính): Phiên 4.
select null::bigint as game_id, null::date as snapshot_date, null::bigint as owners_min,
       null::bigint as owners_max, 'steamspy'::text as _source,
       null::timestamptz as _loaded_at, null::uuid as _run_id
where false
