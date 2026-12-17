"""Tạo HttpClient cho từng nguồn theo config/sources.yaml."""

from __future__ import annotations

import logging
from dataclasses import replace

from gamepulse_pipeline.collectors.base import HttpClient
from gamepulse_pipeline.settings import Settings, get_settings

log = logging.getLogger(__name__)

STEAM_API_BASE = "https://api.steampowered.com"


def steam_web_api(settings: Settings | None = None) -> HttpClient:
    s = settings or get_settings()
    return HttpClient(s.source("steam_web_api"))


def steam_store(settings: Settings | None = None) -> HttpClient:
    s = settings or get_settings()
    return HttpClient(s.source("steam_store"))


def steam_reviews(settings: Settings | None = None) -> HttpClient:
    s = settings or get_settings()
    cfg = s.source("steam_reviews")
    if not cfg.base_url:
        cfg = replace(cfg, base_url=STEAM_API_BASE)
    return HttpClient(cfg)


def itad(settings: Settings | None = None, with_key: bool = True) -> HttpClient:
    s = settings or get_settings()
    headers = {}
    if with_key:
        s.require("ITAD_API_KEY")
        headers["ITAD-API-Key"] = s.itad_api_key or ""
    return HttpClient(s.source("itad"), headers=headers)


def steamspy(settings: Settings | None = None) -> HttpClient:
    s = settings or get_settings()
    return HttpClient(s.source("steamspy"))


def igdb_available(settings: Settings | None = None) -> bool:
    s = settings or get_settings()
    if not (s.twitch_client_id and s.twitch_client_secret):
        log.warning("IGDB bỏ qua: thiếu TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET")
        return False
    return True
