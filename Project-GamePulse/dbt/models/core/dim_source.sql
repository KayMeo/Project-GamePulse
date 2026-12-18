-- Danh mục nguồn + ghi công (ITAD: bắt buộc ghi nguồn khi hiển thị giá).
select * from (values
    (1::bigint, 'steam', 'Steam', 'https://store.steampowered.com',
     'Data from Steam', 'Steam Web API Terms of Use'),
    (2::bigint, 'itad', 'IsThereAnyDeal', 'https://isthereanydeal.com',
     'Price data by IsThereAnyDeal', 'ITAD API terms: attribution required, prices not modified'),
    (3::bigint, 'igdb', 'IGDB', 'https://www.igdb.com',
     'Data by IGDB', 'Twitch Developer Services Agreement'),
    (4::bigint, 'steamspy', 'SteamSpy', 'https://steamspy.com',
     'Estimates by SteamSpy', 'Estimates only; not used for ranking or revenue')
) as t(source_id, code, name, url, attribution_text, license_note)
