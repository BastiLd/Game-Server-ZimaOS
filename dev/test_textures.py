"""
Tests for backend/textures.py against the fake Mojang server. (Opus 5.6)

Run from the repository root:  python -m pytest dev/test_textures.py
"""
from __future__ import annotations

import hashlib
import threading
import time
import zipfile
from pathlib import Path

import httpx
import pytest
import uvicorn
from fastapi import HTTPException

from backend.textures import TextureCache, usable
from dev import fake_mojang

PORT = 8896
MANIFEST = f"http://127.0.0.1:{PORT}/manifest.json"


@pytest.fixture(scope="module", autouse=True)
def mojang():
    fake_mojang.BASE = f"http://127.0.0.1:{PORT}"
    server = uvicorn.Server(uvicorn.Config(fake_mojang.app, port=PORT, log_level="error"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    for _ in range(100):
        if server.started:
            break
        time.sleep(0.05)
    yield
    server.should_exit = True
    thread.join(5)


@pytest.fixture()
def cache(tmp_path: Path) -> TextureCache:
    return TextureCache(tmp_path / "textures", MANIFEST, "test")


def test_offers_releases_from_1_13_newest_first(cache: TextureCache) -> None:
    assert cache.releases() == ["1.21.4", "1.21.3", "1.21.1", "1.20.6"]
    assert cache.latest() == "1.21.4"


@pytest.mark.parametrize("version,ok", [
    ("1.21.3", True), ("1.13", True), ("26.1", True), ("1.12.2", False), ("latest", False),
    ("24w45a", False), ("../1.21.3", False), ("1.21.3/..", False), ("1.21.3\n", False), ("", False), (None, False),
])
def test_usable(version, ok: bool) -> None:
    assert usable(version) is ok


def test_keeps_only_block_item_and_chest_pictures(cache: TextureCache) -> None:
    with zipfile.ZipFile(cache.get("1.21.3")) as archive:
        names = archive.namelist()
        assert archive.testzip() is None
    pictures = [n for n in names if n.endswith(".png")]
    assert "assets/minecraft/textures/block/stone.png" in pictures
    others = [n for n in pictures if not n.startswith(("assets/minecraft/textures/block/", "assets/minecraft/textures/item/"))]
    assert others == ["assets/minecraft/textures/entity/chest/normal.png"]
    assert sorted(set(names) - set(pictures)) == ["pack.mcmeta", "version.json"]
    assert cache.cached() == ["1.21.3"]


def test_downloads_a_version_once(cache: TextureCache, monkeypatch) -> None:
    calls = []
    build = cache._build
    monkeypatch.setattr(cache, "_build", lambda *a: (calls.append(a[0]), build(*a)))
    threads = [threading.Thread(target=cache.get, args=("1.20.6",)) for _ in range(6)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert calls == ["1.20.6"]


def test_unknown_and_old_versions(cache: TextureCache) -> None:
    for version, status in (("9.9.9", 404), ("1.12.2", 400), ("../../etc/passwd", 400)):
        with pytest.raises(HTTPException) as caught:
            cache.get(version)
        assert caught.value.status_code == status
    assert cache.cached() == []


def test_wrong_checksum_leaves_nothing_behind(cache: TextureCache, monkeypatch) -> None:
    good = fake_mojang.client("1.21.1")
    monkeypatch.setattr(fake_mojang, "client", lambda version: good + b"x")
    data = httpx.get(f"http://127.0.0.1:{PORT}/1.21.1.json").json()["downloads"]["client"]
    assert data["sha1"] == hashlib.sha1(good + b"x").hexdigest()
    monkeypatch.setattr(cache, "_json", lambda url: (
        fake_mojang.manifest() if url == MANIFEST else {"downloads": {"client": {**data, "sha1": "0" * 40}}}))
    with pytest.raises(HTTPException) as caught:
        cache.get("1.21.1")
    assert caught.value.status_code == 502
    assert cache.cached() == [] and list(cache.folder.iterdir()) == []


def test_only_mojang_addresses(tmp_path: Path) -> None:
    real = TextureCache(tmp_path, "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json", "test")
    assert real._allowed("https://piston-data.mojang.com/v1/objects/x/client.jar")
    for url in ("http://piston-data.mojang.com/x", "https://mojang.com.example.org/x", "https://127.0.0.1/x",
                "https://example.org/.mojang.com", "file:///etc/passwd"):
        assert not real._allowed(url)
