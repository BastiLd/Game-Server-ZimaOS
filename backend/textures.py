"""
CraftControl v1.5.0 - Grundtexturen fuer VAULT-OS (TEXTUREN.exe). (Opus 5.6)

VAULT-OS kann je Server die Block- und Item-Texturen der passenden Minecraft-
Version zeigen. Mitgeliefert wird davon nichts: Erst wenn jemand im Panel eine
Version anfordert, laedt dieses Modul die Client-Datei dieser Version direkt
von Mojang, prueft Groesse und SHA-1 und behaelt nur die Bilder unter
``assets/minecraft/textures/block`` und ``.../item`` sowie die Truhe
(``entity/chest/normal.png``), zusammen rund 1 MB.

  * GET /api/textures/overview   Server mit aufgeloester Version, waehlbare
                                 Versionen (ab 1.13), schon geladene Versionen
  * GET /api/textures/{version}  ZIP-Datei mit den Texturen der Version

Die Versionsnummer wird nur im Mojang-Manifest nachgeschlagen; es entsteht nie
eine Adresse oder ein Dateipfad aus der Eingabe selbst.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import tempfile
import threading
import time
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException
from fastapi.responses import FileResponse

log = logging.getLogger("craftcontrol.textures")

VERSION_RE = re.compile(r"\d{1,3}(\.\d{1,3}){1,2}", re.ASCII)
TEXTURE_RE = re.compile(
    r"assets/minecraft/textures/((block|item)/[A-Za-z0-9_./-]+|entity/chest/normal)\.png(\.mcmeta)?")
FIRST_VERSION = (1, 13)                     # vorher hiessen die Ordner blocks/items
MAX_CLIENT_BYTES = 200 * 1024 * 1024        # heutige Client-Dateien: rund 30 MB
MAX_TEXTURE_BYTES = 100 * 1024 * 1024       # entpackt; heute rund 2 MB
MAX_META_BYTES = 8 * 1024 * 1024
MANIFEST_TTL = 6 * 3600.0


def version_key(version: str) -> Tuple[int, ...]:
    return tuple(int(part) for part in version.split("."))


def usable(version: Any) -> bool:
    return isinstance(version, str) and bool(VERSION_RE.fullmatch(version)) and version_key(version) >= FIRST_VERSION


class TextureCache:
    """Laedt und behaelt je Version eine ZIP-Datei mit den Texturen."""

    def __init__(self, folder: Path, manifest_url: str, user_agent: str) -> None:
        self.folder = folder
        self.manifest_url = manifest_url
        self.headers = {"User-Agent": user_agent}
        # Fuer Tests darf das Manifest woanders liegen; Downloads gehen dann nur dorthin.
        self.test_host = "" if self._is_mojang(manifest_url) else (urlsplit(manifest_url).hostname or "")
        self._manifest: Tuple[float, Optional[Dict[str, Any]]] = (0.0, None)
        self._lock = threading.Lock()
        self._locks: Dict[str, threading.Lock] = {}

    @staticmethod
    def _is_mojang(url: str) -> bool:
        parts = urlsplit(url)
        return parts.scheme == "https" and (parts.hostname or "").endswith(".mojang.com")

    def _allowed(self, url: str) -> bool:
        if self.test_host:
            return urlsplit(url).hostname == self.test_host
        return self._is_mojang(url)

    def _json(self, url: str) -> Dict[str, Any]:
        if not self._allowed(url):
            raise ValueError(f"Adresse nicht erlaubt: {urlsplit(url).hostname}")
        with httpx.Client(timeout=20) as client:
            answer = client.get(url, headers=self.headers)
            answer.raise_for_status()
            if len(answer.content) > MAX_META_BYTES:
                raise ValueError("Antwort zu gross")
            return answer.json()

    def manifest(self) -> Dict[str, Any]:
        with self._lock:
            stamp, data = self._manifest
            if data is None or time.time() - stamp > MANIFEST_TTL:
                try:
                    data = self._json(self.manifest_url)
                except Exception:
                    if data is None:
                        raise
                    log.warning("Mojang-Manifest nicht erreichbar, nutze den letzten Stand")
                self._manifest = (time.time(), data)
            return data

    def releases(self) -> List[str]:
        entries = self.manifest().get("versions") or []
        found = [v.get("id") for v in entries if v.get("type") == "release" and usable(v.get("id"))]
        return sorted(found, key=version_key, reverse=True)

    def latest(self) -> Optional[str]:
        release = (self.manifest().get("latest") or {}).get("release")
        return release if usable(release) else None

    def path(self, version: str) -> Path:
        return self.folder / f"{version}.zip"

    def cached(self) -> List[str]:
        if not self.folder.is_dir():
            return []
        names = [f.stem for f in self.folder.glob("*.zip")]
        return sorted((n for n in names if usable(n)), key=version_key, reverse=True)

    def get(self, version: str) -> Path:
        """Pfad der ZIP-Datei; laedt sie beim ersten Mal (je Version nur einmal gleichzeitig)."""
        if not usable(version):
            raise HTTPException(400, "Unterstützt werden Release-Versionen ab 1.13, zum Beispiel 1.21.3")
        with self._lock:
            lock = self._locks.setdefault(version, threading.Lock())
        with lock:
            target = self.path(version)
            if target.is_file():
                return target
            try:
                entry = next(
                    (v for v in self.manifest().get("versions") or [] if v.get("id") == version), None)
                if entry is None:
                    raise HTTPException(404, f"Die Version {version} gibt es bei Mojang nicht")
                download = (self._json(entry["url"]).get("downloads") or {}).get("client") or {}
                self._build(version, download, target)
            except HTTPException:
                raise
            except httpx.HTTPError as exc:
                log.warning("Texturen %s: Mojang nicht erreichbar (%s)", version, exc)
                raise HTTPException(502, "Mojang ist gerade nicht erreichbar") from exc
            except Exception as exc:  # noqa: BLE001
                log.warning("Texturen %s: %s", version, exc)
                raise HTTPException(502, "Die Client-Datei von Mojang konnte nicht gelesen werden") from exc
            return target

    def _build(self, version: str, download: Dict[str, Any], target: Path) -> None:
        url, sha1 = str(download.get("url") or ""), str(download.get("sha1") or "")
        if not self._allowed(url) or not re.fullmatch(r"[0-9a-f]{40}", sha1):
            raise ValueError("unerwartete Angaben zur Client-Datei")
        self.folder.mkdir(parents=True, exist_ok=True)
        log.info("Lade die Client-Datei %s von Mojang", version)
        with tempfile.TemporaryDirectory(dir=self.folder) as work:
            jar = Path(work) / "client.jar"
            digest, size = hashlib.sha1(), 0  # noqa: S324 - Mojang veroeffentlicht SHA-1
            with httpx.Client(timeout=httpx.Timeout(20, read=60)) as client, \
                    client.stream("GET", url, headers=self.headers) as answer, jar.open("wb") as out:
                answer.raise_for_status()
                for chunk in answer.iter_bytes(1 << 16):
                    size += len(chunk)
                    if size > MAX_CLIENT_BYTES:
                        raise ValueError("Client-Datei zu gross")
                    digest.update(chunk)
                    out.write(chunk)
            if digest.hexdigest() != sha1:
                raise ValueError("Pruefsumme der Client-Datei stimmt nicht")
            packed = Path(work) / "textures.zip"
            count = self._extract(jar, packed, version)
            os.replace(packed, target)
        log.info("Texturen %s bereit: %d Dateien, %d KB", version, count, target.stat().st_size // 1024)

    @staticmethod
    def _extract(jar: Path, packed: Path, version: str) -> int:
        """Nur Block- und Item-Bilder und die Truhe, unveraendert; alles andere bleibt in der Client-Datei."""
        count, total = 0, 0
        meta = {"pack": {"description": f"Minecraft {version}", "pack_format": 0}}
        with zipfile.ZipFile(jar) as source, \
                zipfile.ZipFile(packed, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as out:
            if "version.json" in source.namelist() and source.getinfo("version.json").file_size < MAX_META_BYTES:
                info = json.loads(source.read("version.json"))
                pack = info.get("pack_version")
                number = pack.get("resource", pack.get("resource_major")) if isinstance(pack, dict) else pack
                if isinstance(number, int):
                    meta["pack"]["pack_format"] = number
            for item in source.infolist():
                if not TEXTURE_RE.fullmatch(item.filename) or ".." in item.filename:
                    continue
                total += item.file_size
                if total > MAX_TEXTURE_BYTES:
                    raise ValueError("Texturen zu gross")
                out.writestr(item.filename, source.read(item))
                count += item.filename.endswith(".png")
            if count == 0:
                raise ValueError("keine Texturen in der Client-Datei")
            out.writestr("pack.mcmeta", json.dumps(meta))
            out.writestr("version.json", json.dumps({"id": version}))
        return count


def register(m: Any) -> None:
    """Haengt die Routen an die App aus main.py und nutzt deren Docker-Helfer."""
    app = m.app
    cache = TextureCache(
        folder=m.STATE_DIR / ".textures",
        manifest_url=os.getenv("CRAFTCONTROL_MOJANG_MANIFEST", "").strip() or m.MOJANG_MANIFEST,
        user_agent=m.MODRINTH_UA,
    )

    @app.get("/api/textures/overview")
    def textures_overview() -> Dict[str, Any]:
        source, latest = "mojang", None
        try:
            versions, latest = cache.releases(), cache.latest()
        except Exception as exc:  # noqa: BLE001
            log.warning("Mojang-Manifest nicht erreichbar (%s) - Fallback aktiv.", exc)
            source = "fallback"
            versions = [v for v in m._MC_VERSIONS_FALLBACK if usable(v)]
        servers = []
        for container in m._list_managed_containers():
            labels = container.labels
            wanted = str(labels.get(m.VERSION_LABEL) or "latest").strip()
            resolved = latest if wanted.lower() == "latest" else wanted
            servers.append({
                "id": container.name,
                "name": labels.get(m.NAME_LABEL) or container.name,
                "software": labels.get(m.SOFTWARE_LABEL) or "Vanilla",
                "version": wanted,
                "resolved": resolved if usable(resolved) else None,
            })
        return {"source": source, "latest": latest, "versions": versions,
                "cached": cache.cached(), "servers": servers}

    @app.get("/api/textures/{version}")
    def textures_of(version: str) -> FileResponse:
        path = cache.get(version)
        return FileResponse(path, media_type="application/zip", filename=f"minecraft-{version}-texturen.zip",
                            headers={"Cache-Control": "private, max-age=86400"})
