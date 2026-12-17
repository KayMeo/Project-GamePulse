from pathlib import Path

from gamepulse_pipeline.flows.dump import dump_path, pg_env


def test_pg_env_keeps_password_out_of_args():
    args, env = pg_env("postgres://pipeline:s%40cret@db.local:6543/gamepulse?sslmode=require")
    assert args == ["-h", "db.local", "-p", "6543", "-U", "pipeline", "-d", "gamepulse"]
    assert "s@cret" not in " ".join(args)
    assert env["PGPASSWORD"] == "s@cret" and env["PGSSLMODE"] == "require"


def test_dump_path_convention(tmp_path: Path):
    assert dump_path(tmp_path, "2026-12-17") == tmp_path / "dumps" / "dt=2026-12-17" / "core_marts.dump"


def test_find_pg_dump_prefers_configured_path(tmp_path: Path):
    import pytest

    from gamepulse_pipeline.flows.dump import find_pg_dump

    exe = tmp_path / "pg_dump.exe"
    exe.write_bytes(b"")
    assert find_pg_dump(str(exe)) == str(exe)
    with pytest.raises(RuntimeError, match="PG_DUMP_PATH"):
        find_pg_dump(str(tmp_path / "missing.exe"))
