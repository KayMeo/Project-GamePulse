"""Lưu bản gốc response: NDJSON gzip, cùng cấu trúc key cho local và S3.

Key: raw/source=<nguồn>/endpoint=<endpoint>/dt=YYYY-MM-DD/run_id=<uuid>/part-0001.ndjson.gz
Mỗi dòng: {request_key, params, http_status, fetched_at, payload}
"""

from __future__ import annotations

import gzip
import json
from abc import ABC, abstractmethod
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from datetime import UTC, date, datetime
from pathlib import Path, PurePosixPath
from typing import Any
from uuid import UUID


@dataclass
class RawRecord:
    request_key: str
    params: dict[str, Any] | None
    http_status: int
    fetched_at: datetime
    payload: Any

    def to_json(self) -> dict[str, Any]:
        return {
            "request_key": self.request_key,
            "params": self.params,
            "http_status": self.http_status,
            "fetched_at": self.fetched_at.astimezone(UTC).isoformat(),
            "payload": self.payload,
        }

    @classmethod
    def from_json(cls, d: dict[str, Any]) -> RawRecord:
        return cls(
            request_key=str(d["request_key"]),
            params=d.get("params"),
            http_status=int(d["http_status"]),
            fetched_at=datetime.fromisoformat(d["fetched_at"]),
            payload=d.get("payload"),
        )


def build_key(source: str, endpoint: str, dt: date, run_id: UUID | str, part: int = 1) -> str:
    """Key dạng POSIX (dùng '/' cho cả local và S3)."""
    return str(PurePosixPath(
        "raw", f"source={source}", f"endpoint={endpoint}", f"dt={dt.isoformat()}",
        f"run_id={run_id}", f"part-{part:04d}.ndjson.gz",
    ))


def encode_records(records: Iterable[RawRecord]) -> bytes:
    lines = (json.dumps(r.to_json(), ensure_ascii=False, separators=(",", ":")) for r in records)
    body = "\n".join(lines) + "\n"
    # mtime=0 → cùng nội dung cho cùng bytes (idempotent)
    return gzip.compress(body.encode("utf-8"), mtime=0)


def decode_records(data: bytes) -> Iterator[RawRecord]:
    # Chỉ tách theo "\n": splitlines() còn tách ở  , \x85, \x1c... có thể nằm trong chuỗi JSON
    for line in gzip.decompress(data).decode("utf-8").split("\n"):
        if line.strip():
            yield RawRecord.from_json(json.loads(line))


class RawStorage(ABC):
    @abstractmethod
    def put(self, key: str, data: bytes, content_type: str | None = None) -> str: ...

    @abstractmethod
    def get(self, key: str) -> bytes: ...

    @abstractmethod
    def exists(self, key: str) -> bool: ...

    @abstractmethod
    def list(self, prefix: str) -> list[str]: ...

    def write_records(self, source: str, endpoint: str, run_id: UUID | str,
                      records: list[RawRecord], dt: date | None = None, part: int = 1) -> str:
        dt = dt or datetime.now(UTC).date()
        key = build_key(source, endpoint, dt, run_id, part)
        self.put(key, encode_records(records))
        return key

    def read_records(self, key: str) -> list[RawRecord]:
        return list(decode_records(self.get(key)))


class LocalStorage(RawStorage):
    def __init__(self, root: Path) -> None:
        # root tương ứng với bucket; key bắt đầu bằng "raw/..."
        # LOCAL_RAW_DIR=./data/raw → root là ./data
        self.root = Path(root)

    def _path(self, key: str) -> Path:
        path = self.root.joinpath(*PurePosixPath(key).parts)
        if self.root.resolve() not in path.resolve().parents:
            raise ValueError(f"key không hợp lệ: {key}")
        return path

    def put(self, key: str, data: bytes, content_type: str | None = None) -> str:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(path.suffix + ".tmp")
        tmp.write_bytes(data)
        tmp.replace(path)          # ghi nguyên tử
        return key

    def get(self, key: str) -> bytes:
        return self._path(key).read_bytes()

    def exists(self, key: str) -> bool:
        return self._path(key).is_file()

    def list(self, prefix: str) -> list[str]:
        base = self.root
        out = []
        for p in base.rglob("*.ndjson.gz"):
            key = p.relative_to(base).as_posix()
            if key.startswith(prefix):
                out.append(key)
        return sorted(out)


class S3Storage(RawStorage):
    def __init__(self, bucket: str, region: str = "us-east-1", client: Any = None) -> None:
        if client is None:
            import boto3  # chỉ cần khi RAW_STORAGE=s3

            client = boto3.client("s3", region_name=region)
        self.bucket = bucket
        self.client = client

    def put(self, key: str, data: bytes, content_type: str | None = None) -> str:
        extra = ({"ContentType": content_type} if content_type else
                 {"ContentType": "application/x-ndjson", "ContentEncoding": "gzip"})
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, **extra)
        return key

    def get(self, key: str) -> bytes:
        return self.client.get_object(Bucket=self.bucket, Key=key)["Body"].read()

    def exists(self, key: str) -> bool:
        resp = self.client.list_objects_v2(Bucket=self.bucket, Prefix=key, MaxKeys=1)
        return any(o["Key"] == key for o in resp.get("Contents", []))

    def list(self, prefix: str) -> list[str]:
        keys: list[str] = []
        paginator = self.client.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
            keys.extend(o["Key"] for o in page.get("Contents", []))
        return sorted(keys)


def get_storage(settings: Any = None) -> RawStorage:
    if settings is None:
        from gamepulse_pipeline.settings import get_settings

        settings = get_settings()
    if settings.raw_storage == "s3":
        if not settings.s3_bucket:
            raise RuntimeError("Thiếu biến môi trường: S3_BUCKET (RAW_STORAGE=s3)")
        return S3Storage(settings.s3_bucket, settings.aws_region)
    if settings.raw_storage != "local":
        raise RuntimeError(f"RAW_STORAGE không hợp lệ: {settings.raw_storage} (local|s3)")
    raw_dir = Path(settings.local_raw_dir)
    # key đã có tiền tố "raw/", nên gốc là thư mục cha khi LOCAL_RAW_DIR kết thúc bằng "raw"
    root = raw_dir.parent if raw_dir.name == "raw" else raw_dir
    return LocalStorage(root)
