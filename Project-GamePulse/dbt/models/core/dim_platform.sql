-- PC OS từ Steam. Console/handheld (IGDB): Phiên 4.
select * from (values
    (1::bigint, 'windows', 'Windows', 'pc_os'),
    (2::bigint, 'mac', 'macOS', 'pc_os'),
    (3::bigint, 'linux', 'Linux', 'pc_os')
) as t(platform_id, code, name, platform_type)
