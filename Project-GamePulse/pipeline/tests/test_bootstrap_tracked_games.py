from datetime import date

from gamepulse_pipeline.flows.bootstrap_tracked_games import (
    Candidate,
    parse_store_item,
    select_games,
)

TODAY = date(2026, 12, 17)


def item(appid, type_=0, count=1000, ts=1_600_000_000, **kw):
    d = {"appid": appid, "success": 1, "type": type_, "name": f"G{appid}", "visible": True,
         "release": {"steam_release_date": ts},
         "reviews": {"summary_filtered": {"review_count": count}}}
    d.update(kw)
    return d


def test_parse_filters_non_games_and_unreleased():
    assert parse_store_item(item(1), TODAY).review_count == 1000
    assert parse_store_item(item(2, type_=4), TODAY) is None          # DLC
    assert parse_store_item(item(3, type_=6), TODAY) is None          # software
    assert parse_store_item(item(4, success=15), TODAY) is None       # không tồn tại
    assert parse_store_item(item(5, visible=False), TODAY) is None
    assert parse_store_item(item(6, ts=1_900_000_000), TODAY) is None  # chưa phát hành
    assert parse_store_item(item(7, count=0), TODAY) is None
    assert parse_store_item(item(250820), TODAY) is None              # SteamVR
    coming = item(8, release={"is_coming_soon": True})
    assert parse_store_item(coming, TODAY) is None


def test_parse_real_fixture_shape():
    # rút từ response GetItems thật (spike)
    real = {"appid": 570, "success": 1, "visible": True, "name": "Dota 2", "type": 0,
            "release": {"steam_release_date": 1373389200, "original_release_date": 0},
            "reviews": {"summary_filtered": {"review_count": 2850896, "percent_positive": 80}}}
    c = parse_store_item(real, TODAY)
    assert c == Candidate(570, "Dota 2", 2850896, date(2013, 7, 9))


def test_select_groups():
    old = date(2020, 1, 1)
    cands = [Candidate(i, f"T{i}", 10_000 - i, old) for i in range(1, 11)]
    cands += [Candidate(100, "NewBig", 50_000, date(2026, 6, 1)),      # vào top
              Candidate(101, "NewA", 900, date(2026, 3, 1)),
              Candidate(102, "NewB", 600, date(2025, 12, 20)),
              Candidate(103, "NewLow", 499, date(2026, 3, 1)),          # dưới ngưỡng
              Candidate(104, "TooOld", 800, date(2025, 12, 1))]        # quá 12 tháng
    rows = select_games(cands, TODAY, top_n=3, new_n=5, new_min_reviews=500)
    top = [c.appid for c, g in rows if g == "top_reviews"]
    new = [c.appid for c, g in rows if g == "new_release"]
    assert top == [100, 1, 2]
    assert new == [101, 102]
    assert len({c.appid for c, _ in rows}) == len(rows)
