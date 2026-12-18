"""Load active tracked games; fall back to CSV only when the table is empty."""

from __future__ import annotations

import csv
import logging
from dataclasses import dataclass
from pathlib import Path

import psycopg

from gamepulse_pipeline.settings import SEED_TRACKED_GAMES

log = logging.getLogger(__name__)

SQL_ACTIVE = """
SELECT steam_appid, name, tracking_group
FROM admin.tracked_game
WHERE is_active
ORDER BY steam_appid
"""


@dataclass(frozen=True)
class TrackedGame:
    steam_appid: int
    name: str
    tracking_group: str


def from_db(conn: psycopg.Connection) -> list[TrackedGame]:
    with conn.cursor() as cur:
        cur.execute(SQL_ACTIVE)
        return [TrackedGame(int(a), n, g) for a, n, g in cur.fetchall()]


def from_seed(path: Path = SEED_TRACKED_GAMES) -> list[TrackedGame]:
    if not path.is_file():
        return []
    with path.open(encoding="utf-8", newline="") as f:
        return [TrackedGame(int(r["steam_appid"]), r["name"], r["tracking_group"])
                for r in csv.DictReader(f) if r.get("steam_appid")]


def load_tracked_games(
    conn: psycopg.Connection,
    seed: Path = SEED_TRACKED_GAMES,
) -> tuple[list[TrackedGame], str]:
    """Use seed only when the tracked-game table is empty."""
    games = from_db(conn)

    if games:
        return games, "admin.tracked_game"

    with conn.cursor() as cur:
        cur.execute(
            "SELECT EXISTS (SELECT 1 FROM admin.tracked_game)"
        )
        has_tracked_games = cur.fetchone()[0]

    if has_tracked_games:
        log.info("All tracked games are disabled")
        return [], "admin.tracked_game"

    games = from_seed(seed)
    log.info("Using seed tracked games (%d games)", len(games))
    return games, "seed"