"""Unit test storage local/S3 (S3 dùng client giả, không gọi AWS)."""

from __future__ import annotations

import io
from datetime import UTC, date, datetime
from pathlib import Path
from types import SimpleNamespace
from uuid import UUID

import pytest

from gamepulse_pipeline.storage import (
    LocalStorage,
    RawRecord,
    S3Storage,
    build_key,
    decode_records,
    encode_records,
    get_storage,
)
from gamepulse_pipeline.storage.raw_loader import parse_key

RUN = UUID("11111111-2222-3333-4444-555555555555")


def rec(key="730", payload=None) -> RawRecord:
    return RawRecord(request_key=key, params={"appid": int(key)}, http_status=200,
                     fetched_at=datetime(2026, 12, 17, 5, 5, tzinfo=UTC),
                     payload=payload if payload is not None else {"response": {"player_count": 1}})


def test_build_key_matches_convention():
    key = build_key("steam_web_api", "current_players", date(2026, 12, 17), RUN)
    assert key == ("raw/source=steam_web_api/endpoint=current_players/dt=2026-12-17/"
                   f"run_id={RUN}/part-0001.ndjson.gz")
    meta = parse_key(key)
    assert meta["source"] == "steam_web_api" and meta["run_id"] == str(RUN)


def test_encode_decode_roundtrip_unicode():
    records = [rec("730"), rec("570", {"name": "Dota 2 – ドータ"})]
    data = encode_records(records)
    back = list(decode_records(data))
    assert [r.to_json() for r in back] == [r.to_json() for r in records]


def test_roundtrip_unicode_line_separators():
    # Tên game thật có thể chứa  , \x85, \x1c – không được làm vỡ NDJSON
    weird = {"name": "A B C\x85D\x1cE\x1dF\x1eG\x0bH\x0cI\rJ"}
    back = list(decode_records(encode_records([rec("1", weird), rec("2")])))
    assert len(back) == 2 and back[0].payload == weird


def test_encode_is_deterministic():
    assert encode_records([rec()]) == encode_records([rec()])


def test_local_storage_write_read(tmp_path: Path):
    st = LocalStorage(tmp_path)
    key = st.write_records("steam", "appdetails", RUN, [rec()], dt=date(2026, 12, 17))
    assert st.exists(key)
    assert (tmp_path / "raw" / "source=steam").is_dir()
    assert st.read_records(key)[0].request_key == "730"
    assert st.list("raw/source=steam/") == [key]
    assert st.list("raw/source=other/") == []


def test_local_storage_overwrite_same_key_idempotent(tmp_path: Path):
    st = LocalStorage(tmp_path)
    k1 = st.write_records("s", "e", RUN, [rec()], dt=date(2026, 1, 1))
    k2 = st.write_records("s", "e", RUN, [rec()], dt=date(2026, 1, 1))
    assert k1 == k2 and len(st.list("raw/")) == 1


def test_local_storage_rejects_path_traversal(tmp_path: Path):
    st = LocalStorage(tmp_path / "root")
    with pytest.raises(ValueError):
        st.put("../evil.ndjson.gz", b"x")


class FakeS3:
    def __init__(self):
        self.objects: dict[str, bytes] = {}

    def put_object(self, Bucket, Key, Body, **kw):
        self.objects[Key] = Body

    def get_object(self, Bucket, Key):
        return {"Body": io.BytesIO(self.objects[Key])}

    def list_objects_v2(self, Bucket, Prefix, MaxKeys=1000):
        keys = sorted(k for k in self.objects if k.startswith(Prefix))[:MaxKeys]
        return {"Contents": [{"Key": k} for k in keys]}

    def get_paginator(self, name):
        s3 = self

        class P:
            def paginate(self, Bucket, Prefix):
                yield s3.list_objects_v2(Bucket, Prefix)

        return P()


def test_s3_storage_same_keys_as_local(tmp_path: Path):
    s3 = S3Storage("bucket", client=FakeS3())
    local = LocalStorage(tmp_path)
    k_s3 = s3.write_records("itad", "prices", RUN, [rec()], dt=date(2026, 12, 17))
    k_local = local.write_records("itad", "prices", RUN, [rec()], dt=date(2026, 12, 17))
    assert k_s3 == k_local
    assert s3.exists(k_s3) and not s3.exists(k_s3 + "x")
    assert s3.read_records(k_s3)[0].payload == rec().payload
    assert s3.list("raw/source=itad/") == [k_s3]
    assert s3.get(k_s3) == local.get(k_local)


def _settings(**kw):
    base = {"raw_storage": "local", "local_raw_dir": Path("data/raw"), "s3_bucket": None,
                "aws_region": "us-east-1"}
    base.update(kw)
    return SimpleNamespace(**base)


def test_get_storage_local_root_is_parent_of_raw(tmp_path: Path):
    st = get_storage(_settings(local_raw_dir=tmp_path / "data" / "raw"))
    assert isinstance(st, LocalStorage) and st.root == tmp_path / "data"


def test_get_storage_s3_requires_bucket():
    with pytest.raises(RuntimeError, match="S3_BUCKET"):
        get_storage(_settings(raw_storage="s3"))


def test_get_storage_invalid_backend():
    with pytest.raises(RuntimeError):
        get_storage(_settings(raw_storage="ftp"))


def test_s3_put_custom_content_type():
    fake = FakeS3()
    calls = {}
    orig = fake.put_object

    def put_object(**kw):
        calls.update(kw)
        orig(**kw)

    fake.put_object = put_object
    S3Storage("b", client=fake).put("dumps/x.dump", b"x", content_type="application/octet-stream")
    assert calls["ContentType"] == "application/octet-stream" and "ContentEncoding" not in calls
