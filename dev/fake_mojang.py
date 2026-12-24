"""
Tiny stand-in for Mojang's version manifest and client files, for local work
and for the tests, without internet and without any Mojang file. (Opus 5.6)

Run:  uvicorn dev.fake_mojang:app --port 8897
and start the panel with
      CRAFTCONTROL_MOJANG_MANIFEST=http://127.0.0.1:8897/manifest.json

Every client file is built in memory: plain coloured 16x16 pictures under the
names VAULT-OS uses, one colour family per version, plus a few other files
that the panel must leave out.
"""
from __future__ import annotations

import hashlib
import io
import json
import re
import struct
import zipfile
import zlib
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List

from fastapi import FastAPI, HTTPException
from fastapi.responses import Response

app = FastAPI(title="Fake Mojang")
BASE = "http://127.0.0.1:8897"
# 1.12.2 has the old folders and must not be offered, the snapshot neither.
VERSIONS = ["1.21.4", "1.21.3", "1.21.1", "1.20.6", "1.12.2"]
COLOURS = {"1.21.4": (230, 180, 40), "1.21.3": (40, 200, 200), "1.21.1": (200, 60, 200), "1.20.6": (120, 120, 240)}
MAP = Path(__file__).resolve().parent.parent / "vault-os/web/src/textures/map.ts"
ICONS = MAP.parent.parent / "lib/itemIcons.ts"


def png(red: int, green: int, blue: int, size: int = 16) -> bytes:
    row = b"\0" + bytes((red, green, blue, 255)) * size
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    head = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(row * size)) + chunk(b"IEND", b"")


def names() -> List[str]:
    found = {f"{kind}/{name}" for kind, name in re.findall(r"\b(block|item)\('([a-z0-9_]+)'\)", MAP.read_text("utf-8"))}
    found |= {f"item/{name}" for name in ("diamond_pickaxe", "iron_shovel", "diamond", "bread", "elytra", "trident")}
    if ICONS.is_file():
        found |= {f"item/{name}" for name in re.findall(r"^\s+'?([a-z_]+)'?:", ICONS.read_text("utf-8"), re.M)}
    return sorted(found)


@lru_cache(maxsize=None)
def client(version: str) -> bytes:
    colour = COLOURS.get(version, (90, 90, 90))
    folder = {"block": "blocks", "item": "items"} if version == "1.12.2" else {"block": "block", "item": "item"}
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as jar:
        jar.writestr("version.json", json.dumps({"id": version, "pack_version": {"resource": 42, "data": 57}}))
        jar.writestr("net/minecraft/client/main/Main.class", b"not a texture")
        jar.writestr("assets/minecraft/textures/entity/chest/normal.png", png(*colour, size=64))
        jar.writestr("assets/minecraft/textures/entity/pig/pig.png", png(*colour, size=64))
        for name in names():
            kind, file = name.split("/", 1)
            jar.writestr(f"assets/minecraft/textures/{folder[kind]}/{file}.png", png(*colour))
    return out.getvalue()


@app.get("/manifest.json")
def manifest() -> Dict[str, Any]:
    versions = [{"id": v, "type": "release", "url": f"{BASE}/{v}.json"} for v in VERSIONS]
    versions.insert(1, {"id": "24w45a", "type": "snapshot", "url": f"{BASE}/24w45a.json"})
    return {"latest": {"release": VERSIONS[0], "snapshot": "24w45a"}, "versions": versions}


@app.get("/{version}.json")
def version_file(version: str) -> Dict[str, Any]:
    if version not in VERSIONS:
        raise HTTPException(404)
    data = client(version)
    return {"id": version, "downloads": {"client": {
        "url": f"{BASE}/{version}/client.jar", "sha1": hashlib.sha1(data).hexdigest(), "size": len(data)}}}


@app.get("/{version}/client.jar")
def client_file(version: str) -> Response:
    if version not in VERSIONS:
        raise HTTPException(404)
    return Response(client(version), media_type="application/java-archive")
