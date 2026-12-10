"""
CraftControl v1.3.0 - Erweiterungen.

Dieses Modul haengt neue API-Routen an die bestehende FastAPI-App:

  * Plugins & Mods:  Durchsuchen mit Kategorien/Sortierung/Seiten, Projekt-
                     Details mit Versionen und Abhaengigkeiten, Installation
                     inkl. benoetigter Abhaengigkeiten, Erkennung installierter
                     Dateien per Hash, Update-Pruefung, Aktivieren/Deaktivieren.
  * Server:          Software/Version/RAM wirklich aendern (Container wird mit
                     gleichem Volume und Port neu erstellt).
  * Dateien:         echter Datei-Browser fuer /data (lesen, schreiben,
                     hochladen, herunterladen, umbenennen, loeschen).
  * Zugriff:         Whitelist, Operatoren und Bans als Listen statt JSON.
  * Prototyp:        liefert die statische VAULT-OS-Vorschau unter /vault aus.

Es wird am Ende von main.py ueber ``register(module)`` eingebunden und nutzt
dessen Helfer, damit Verhalten (Auth, Docker-Zugriff) an einer Stelle bleibt.
"""
from __future__ import annotations

import io
import json
import logging
import os
import posixpath
import re
import shlex
import tarfile
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx
from fastapi import File, HTTPException, UploadFile
from fastapi.responses import FileResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

log = logging.getLogger("craftcontrol.extras")

APP_VERSION = "1.3.0"
VAULT_DIR = Path(os.getenv("CRAFTCONTROL_VAULT_DIR", "/app/vault"))

# Dateinamen, die wir im Plugin-/Mod-Ordner anfassen duerfen.
SAFE_JAR_RE = re.compile(r"^[A-Za-z0-9._\-+ ]+\.jar(\.disabled)?$")
SAFE_NAME_RE = re.compile(r"^[^/\\\x00-\x1f]{1,128}$")
PLAYER_RE = re.compile(r"^[A-Za-z0-9_.\-*]{1,32}$")

MAX_TEXT_KB = 1024          # groesste Textdatei, die der Editor oeffnet
MAX_DEPENDENCIES = 12       # Obergrenze fuer automatisch mitinstallierte Abhaengigkeiten

SORT_INDEX = {"relevance", "downloads", "follows", "newest", "updated"}

# Kategorien, die Modrinth fuer Server-Erweiterungen kennt (fest, damit das
# Panel dafuer keinen zusaetzlichen Request braucht).
CATEGORIES = [
    "adventure", "decoration", "economy", "equipment", "food", "game-mechanics",
    "library", "magic", "management", "minigame", "mobs", "optimization",
    "social", "storage", "technology", "transportation", "utility", "worldgen",
]

# Hash -> Modrinth-Version (aendert sich nie) und Update-Ergebnis (kurz gecacht).
_VERSION_BY_HASH: Dict[str, Optional[Dict[str, Any]]] = {}
_PROJECT_CACHE: Dict[str, Dict[str, Any]] = {}
_UPDATE_CACHE: Dict[str, Tuple[float, Optional[Dict[str, Any]]]] = {}
_UPDATE_TTL = 600.0


class InstallRequest(BaseModel):
    project_id: str
    version_id: Optional[str] = None
    target: Optional[str] = None            # 'plugins' | 'mods'
    with_dependencies: bool = True
    replace_file: Optional[str] = None      # alte Datei, die ersetzt wird (Update)


class ToggleRequest(BaseModel):
    filename: str
    enabled: bool


class UpdateRequest(BaseModel):
    filename: Optional[str] = None          # None = alle mit verfuegbarem Update


class ConfigRequest(BaseModel):
    software: str
    version: str = Field(..., min_length=1, max_length=32)
    ram: int = Field(..., ge=1, le=64)


class FsWriteRequest(BaseModel):
    path: str
    content: str


class FsPathRequest(BaseModel):
    path: str


class FsRenameRequest(BaseModel):
    path: str
    new_name: str


class AccessRequest(BaseModel):
    list: str                               # whitelist | ops | banned
    action: str                             # add | remove
    player: str
    reason: Optional[str] = None


def register(m: Any) -> None:  # noqa: C901 - bewusst ein Block, eine Datei pro Thema lohnt hier nicht
    """Haengt alle v1.3.0-Routen an ``m.app`` (m = das main-Modul)."""
    app = m.app
    app.version = APP_VERSION
    modrinth_base = m.MODRINTH_BASE

    # ------------------------------------------------------------------ utils
    def _exec(container: Any, cmd: List[str]) -> Tuple[int, str]:
        return m._container_exec(container, cmd)

    def _sh(container: Any, script: str) -> Tuple[int, str]:
        return _exec(container, ["sh", "-c", script])

    def _profile(container: Any) -> Dict[str, Any]:
        return m._profile_for(container.labels.get(m.SOFTWARE_LABEL) or "Vanilla")

    def _ext_dirs(container: Any) -> List[str]:
        profile = _profile(container)
        if profile["kind"] == "any":
            return ["/data/plugins", "/data/mods"]
        return [f"/data/{profile['dir']}"]

    def _loaders_for(container: Any, kind: str) -> List[str]:
        profile = _profile(container)
        own = profile["loaders"]
        plugin = [l for l in m.PLUGIN_LOADERS if not own or l in own]
        mod = [l for l in m.MOD_LOADERS if not own or l in own]
        if kind == "plugin":
            return plugin or list(m.PLUGIN_LOADERS)
        if kind == "mod":
            return mod or list(m.MOD_LOADERS)
        return (plugin + mod) or (list(m.PLUGIN_LOADERS) + list(m.MOD_LOADERS))

    def _kind_for(container: Any, requested: str) -> str:
        requested = (requested or "auto").lower()
        if requested not in ("auto", "plugin", "mod", "all"):
            raise HTTPException(400, "kind muss auto, plugin, mod oder all sein")
        if requested == "auto":
            return _profile(container)["kind"]
        return "any" if requested == "all" else requested

    async def _mr_get(client: httpx.AsyncClient, path: str, params: Optional[Dict[str, Any]] = None) -> Any:
        return await m._modrinth_get(client, path, params=params)

    async def _mr_post(client: httpx.AsyncClient, path: str, body: Dict[str, Any]) -> Any:
        try:
            resp = await client.post(f"{modrinth_base}{path}", json=body,
                                     headers={"User-Agent": m.MODRINTH_UA}, timeout=20)
        except httpx.HTTPError as exc:
            raise HTTPException(502, f"Modrinth nicht erreichbar: {exc}")
        if resp.status_code >= 400:
            raise HTTPException(resp.status_code, f"Modrinth-Fehler: {resp.text[:200]}")
        return resp.json()

    def _version_summary(v: Dict[str, Any]) -> Dict[str, Any]:
        files = v.get("files") or []
        primary = next((f for f in files if f.get("primary")), files[0] if files else {})
        return {
            "id": v.get("id"),
            "project_id": v.get("project_id"),
            "name": v.get("name"),
            "version_number": v.get("version_number"),
            "version_type": v.get("version_type") or "release",
            "date_published": v.get("date_published"),
            "downloads": v.get("downloads"),
            "game_versions": v.get("game_versions") or [],
            "loaders": v.get("loaders") or [],
            "filename": primary.get("filename"),
            "size": primary.get("size"),
            "dependencies": [
                {"project_id": d.get("project_id"), "version_id": d.get("version_id"),
                 "type": d.get("dependency_type")}
                for d in (v.get("dependencies") or []) if d.get("project_id")
            ],
        }

    async def _projects(client: httpx.AsyncClient, ids: List[str]) -> Dict[str, Dict[str, Any]]:
        missing = [i for i in dict.fromkeys(ids) if i and i not in _PROJECT_CACHE]
        if missing:
            try:
                data = await _mr_get(client, "/projects", params={"ids": json.dumps(missing)})
            except HTTPException:
                data = []
            for p in data or []:
                _PROJECT_CACHE[p.get("id")] = {
                    "id": p.get("id"), "slug": p.get("slug"), "title": p.get("title"),
                    "description": p.get("description"), "icon_url": p.get("icon_url"),
                    "categories": (p.get("categories") or []) + (p.get("loaders") or []),
                }
        return {i: _PROJECT_CACHE[i] for i in ids if i in _PROJECT_CACHE}

    def _scan_installed(container: Any) -> List[Dict[str, Any]]:
        """Alle .jar und .jar.disabled in den Erweiterungs-Ordnern samt Groesse und SHA-1."""
        items: List[Dict[str, Any]] = []
        for d in _ext_dirs(container):
            qd = shlex.quote(d)
            script = (
                f"for f in {qd}/*.jar {qd}/*.jar.disabled; do "
                "[ -f \"$f\" ] || continue; "
                "printf '%s\\t%s\\t%s\\n' \"$(stat -c %s \"$f\")\" "
                "\"$(sha1sum \"$f\" | cut -d' ' -f1)\" \"$(basename \"$f\")\"; done"
            )
            code, out = _sh(container, script)
            if code != 0:
                continue
            for line in out.splitlines():
                parts = line.split("\t")
                if len(parts) != 3:
                    continue
                size, sha1, name = parts
                items.append({
                    "filename": name,
                    "directory": d,
                    "size": int(size) if size.isdigit() else 0,
                    "sha1": sha1.strip(),
                    "enabled": not name.endswith(".disabled"),
                })
        items.sort(key=lambda i: i["filename"].lower())
        return items

    def _find_installed(container: Any, filename: str) -> Dict[str, Any]:
        if not SAFE_JAR_RE.match(filename or ""):
            raise HTTPException(400, f"Ungueltiger Dateiname: {filename}")
        for d in _ext_dirs(container):
            code, _ = _exec(container, ["test", "-f", f"{d}/{filename}"])
            if code == 0:
                return {"filename": filename, "directory": d}
        raise HTTPException(404, "Datei nicht gefunden")

    async def _identify(client: httpx.AsyncClient, items: List[Dict[str, Any]]) -> None:
        """Ergaenzt jedes Item um das Modrinth-Projekt (per Datei-Hash)."""
        unknown = [i["sha1"] for i in items if i["sha1"] and i["sha1"] not in _VERSION_BY_HASH]
        if unknown:
            try:
                data = await _mr_post(client, "/version_files", {"hashes": unknown, "algorithm": "sha1"})
            except HTTPException as exc:
                log.warning("Hash-Abgleich mit Modrinth fehlgeschlagen: %s", exc.detail)
                data = None
            if isinstance(data, dict):
                for h in unknown:
                    v = data.get(h)
                    _VERSION_BY_HASH[h] = _version_summary(v) if v else None
        project_ids = [(_VERSION_BY_HASH.get(i["sha1"]) or {}).get("project_id") for i in items]
        projects = await _projects(client, [p for p in project_ids if p])
        for item in items:
            v = _VERSION_BY_HASH.get(item["sha1"])
            item["version_number"] = (v or {}).get("version_number")
            item["version_id"] = (v or {}).get("id")
            item["project"] = projects.get((v or {}).get("project_id") or "")

    async def _check_updates(client: httpx.AsyncClient, container: Any, items: List[Dict[str, Any]]) -> None:
        mc_version = container.labels.get(m.VERSION_LABEL) or ""
        now = time.time()
        known = [i for i in items if i.get("project") and i["sha1"]]
        stale = [i["sha1"] for i in known
                 if i["sha1"] not in _UPDATE_CACHE or now - _UPDATE_CACHE[i["sha1"]][0] > _UPDATE_TTL]
        if stale:
            body: Dict[str, Any] = {"hashes": stale, "algorithm": "sha1",
                                    "loaders": _loaders_for(container, "any")}
            if mc_version and mc_version.upper() != "LATEST":
                body["game_versions"] = [mc_version]
            try:
                data = await _mr_post(client, "/version_files/update", body)
            except HTTPException as exc:
                log.warning("Update-Pruefung fehlgeschlagen: %s", exc.detail)
                data = None
            if isinstance(data, dict):
                for h in stale:
                    v = data.get(h)
                    _UPDATE_CACHE[h] = (now, _version_summary(v) if v else None)
        for item in items:
            latest = (_UPDATE_CACHE.get(item["sha1"]) or (0, None))[1]
            item["update"] = None
            if latest and item.get("version_id") and latest.get("id") != item["version_id"]:
                item["update"] = {"version_id": latest["id"], "version_number": latest.get("version_number"),
                                  "filename": latest.get("filename")}

    async def _pick_version(client: httpx.AsyncClient, container: Any, project_id: str,
                            version_id: Optional[str]) -> Dict[str, Any]:
        if version_id:
            return await _mr_get(client, f"/version/{version_id}")
        mc_version = container.labels.get(m.VERSION_LABEL) or ""
        params: Dict[str, Any] = {"loaders": json.dumps(_loaders_for(container, "any"))}
        if mc_version and mc_version.upper() != "LATEST":
            params["game_versions"] = json.dumps([mc_version])
        versions = await _mr_get(client, f"/project/{project_id}/version", params=params)
        if not isinstance(versions, list) or not versions:
            sw = container.labels.get(m.SOFTWARE_LABEL) or "Vanilla"
            raise HTTPException(404, f"Keine kompatible Version fuer {sw} {mc_version} gefunden")
        # Stabile Versionen bevorzugen, sonst die neueste.
        return next((v for v in versions if (v.get("version_type") or "release") == "release"), versions[0])

    def _target_dir(container: Any, version: Dict[str, Any], explicit: Optional[str]) -> str:
        if explicit in ("plugins", "mods"):
            return f"/data/{explicit}"
        classification = m._classify_project(version.get("loaders") or [])
        if classification == "plugin":
            return "/data/plugins"
        if classification == "mod":
            return "/data/mods"
        return f"/data/{_profile(container)['dir']}"

    async def _download_into(client: httpx.AsyncClient, container: Any, version: Dict[str, Any],
                             target_dir: str) -> Dict[str, Any]:
        files = version.get("files") or []
        if not files:
            raise HTTPException(404, "Modrinth-Version enthaelt keine Dateien")
        primary = next((f for f in files if f.get("primary")), files[0])
        filename = primary.get("filename") or ""
        if not primary.get("url") or not filename.lower().endswith(".jar"):
            raise HTTPException(400, "Nur .jar-Dateien werden unterstuetzt")
        if not SAFE_JAR_RE.match(filename):
            raise HTTPException(400, f"Ungueltiger Dateiname: {filename}")
        try:
            r = await client.get(primary["url"], headers={"User-Agent": m.MODRINTH_UA},
                                 timeout=180, follow_redirects=True)
        except httpx.HTTPError as exc:
            raise HTTPException(502, f"Download fehlgeschlagen: {exc}")
        if r.status_code >= 400:
            raise HTTPException(r.status_code, f"Download fehlgeschlagen: {r.text[:200]}")
        m._ensure_plugin_dir(container, target_dir)
        m._put_file_into_container(container, target_dir, filename, r.content)
        full = f"{target_dir}/{filename}"
        _exec(container, ["chmod", "0664", full])
        _sh(container, f"chown $(stat -c '%u:%g' {shlex.quote(target_dir)}) {shlex.quote(full)} 2>/dev/null || true")
        return {
            "filename": filename, "directory": target_dir, "size": len(r.content),
            "project_id": version.get("project_id"), "version_id": version.get("id"),
            "version_number": version.get("version_number"),
        }

    # ------------------------------------------------------- Plugins & Mods API
    @app.get("/api/app/info")
    def app_info() -> Dict[str, Any]:
        return {"version": APP_VERSION, "vault_available": (VAULT_DIR / "index.html").is_file(),
                "categories": CATEGORIES}

    @app.get("/api/servers/{server_id}/ext/browse")
    async def ext_browse(server_id: str, query: str = "", kind: str = "auto", category: str = "",
                         sort: str = "relevance", offset: int = 0, limit: int = 20,
                         any_version: bool = False) -> Dict[str, Any]:
        container = m._get_container(server_id)
        resolved = _kind_for(container, kind)
        loaders = _loaders_for(container, resolved)
        version = container.labels.get(m.VERSION_LABEL) or ""
        if sort not in SORT_INDEX:
            sort = "relevance"
        limit = max(1, min(int(limit or 20), 50))
        offset = max(0, int(offset or 0))

        facets: List[List[str]] = [["project_type:mod", "project_type:plugin"],
                                   [f"categories:{l}" for l in loaders],
                                   ["server_side:required", "server_side:optional"]]
        if version and version.upper() != "LATEST" and not any_version:
            facets.append([f"versions:{version}"])
        if category and category in CATEGORIES:
            facets.append([f"categories:{category}"])

        params = {"query": query or "", "limit": limit, "offset": offset,
                  "index": sort, "facets": json.dumps(facets, separators=(",", ":"))}
        async with httpx.AsyncClient() as client:
            data = await _mr_get(client, "/search", params=params)

        installed_ids = {
            (_VERSION_BY_HASH.get(i["sha1"]) or {}).get("project_id")
            for i in _scan_installed(container)
        }
        profile = _profile(container)
        results = []
        for hit in data.get("hits") or []:
            cats = hit.get("categories") or []
            classification = m._classify_project(cats)
            pid = hit.get("project_id") or hit.get("slug")
            results.append({
                "project_id": pid,
                "slug": hit.get("slug"),
                "title": hit.get("title"),
                "author": hit.get("author"),
                "description": hit.get("description"),
                "downloads": hit.get("downloads"),
                "follows": hit.get("follows"),
                "icon_url": hit.get("icon_url"),
                "date_modified": hit.get("date_modified"),
                "tags": [c for c in (hit.get("display_categories") or cats)
                         if c not in m.PLUGIN_LOADERS and c not in m.MOD_LOADERS][:4],
                "classification": classification,
                "loaders": m._loaders_in(cats),
                "target_dir": m._target_dir_for(classification, profile),
                "installed": pid in installed_ids,
                "url": f"https://modrinth.com/{hit.get('project_type', 'mod')}/{hit.get('slug')}",
            })
        return {
            "query": query, "kind": resolved, "software": container.labels.get(m.SOFTWARE_LABEL) or "Vanilla",
            "version": version, "sort": sort, "category": category,
            "offset": offset, "limit": limit, "total": int(data.get("total_hits") or len(results)),
            "results": results,
        }

    @app.get("/api/servers/{server_id}/ext/project/{project_id}")
    async def ext_project(server_id: str, project_id: str) -> Dict[str, Any]:
        container = m._get_container(server_id)
        if not re.match(r"^[A-Za-z0-9_\-]{1,64}$", project_id):
            raise HTTPException(400, "Ungueltige Projekt-ID")
        mc_version = container.labels.get(m.VERSION_LABEL) or ""
        loaders = _loaders_for(container, "any")
        async with httpx.AsyncClient() as client:
            project = await _mr_get(client, f"/project/{project_id}")
            params: Dict[str, Any] = {"loaders": json.dumps(loaders)}
            if mc_version and mc_version.upper() != "LATEST":
                params["game_versions"] = json.dumps([mc_version])
            versions = await _mr_get(client, f"/project/{project_id}/version", params=params)
            compatible = bool(versions)
            if not versions:
                # Nichts Passendes: trotzdem zeigen, was es gibt (als inkompatibel markiert).
                versions = await _mr_get(client, f"/project/{project_id}/version")
            summaries = [_version_summary(v) for v in (versions or [])[:25]]
            dep_ids = [d["project_id"] for s in summaries for d in s["dependencies"]]
            dep_projects = await _projects(client, dep_ids)

        installed = _scan_installed(container)
        installed_projects = {
            (_VERSION_BY_HASH.get(i["sha1"]) or {}).get("project_id"): i for i in installed
        }
        for s in summaries:
            for d in s["dependencies"]:
                meta = dep_projects.get(d["project_id"]) or {}
                d["title"] = meta.get("title") or d["project_id"]
                d["icon_url"] = meta.get("icon_url")
                d["installed"] = d["project_id"] in installed_projects

        cats = (project.get("categories") or []) + (project.get("loaders") or [])
        classification = m._classify_project(cats)
        current = installed_projects.get(project.get("id"))
        return {
            "project_id": project.get("id"),
            "slug": project.get("slug"),
            "title": project.get("title"),
            "description": project.get("description"),
            "body": (project.get("body") or "")[:20000],
            "icon_url": project.get("icon_url"),
            "downloads": project.get("downloads"),
            "followers": project.get("followers"),
            "license": (project.get("license") or {}).get("id"),
            "updated": project.get("updated"),
            "tags": [c for c in (project.get("categories") or [])],
            "loaders": project.get("loaders") or [],
            "links": {k: project.get(k) for k in ("source_url", "wiki_url", "issues_url", "discord_url")
                      if project.get(k)},
            "gallery": [g.get("url") for g in (project.get("gallery") or [])[:4] if g.get("url")],
            "classification": classification,
            "target_dir": m._target_dir_for(classification, _profile(container)),
            "compatible": compatible,
            "server": {"software": container.labels.get(m.SOFTWARE_LABEL) or "Vanilla", "version": mc_version},
            "installed_file": current["filename"] if current else None,
            "installed_version_id": (_VERSION_BY_HASH.get(current["sha1"]) or {}).get("id") if current else None,
            "versions": summaries,
            "url": f"https://modrinth.com/{project.get('project_type', 'mod')}/{project.get('slug')}",
        }

    @app.post("/api/servers/{server_id}/ext/install")
    async def ext_install(server_id: str, payload: InstallRequest) -> Dict[str, Any]:
        container = m._get_container(server_id)
        done: List[Dict[str, Any]] = []
        skipped: List[Dict[str, Any]] = []
        installed_now = _scan_installed(container)

        async with httpx.AsyncClient() as client:
            await _identify(client, installed_now)
            have = {(i.get("project") or {}).get("id") for i in installed_now}

            main_version = await _pick_version(client, container, payload.project_id, payload.version_id)
            target = _target_dir(container, main_version, payload.target)
            done.append({**await _download_into(client, container, main_version, target), "role": "main"})
            have.add(main_version.get("project_id"))

            if payload.with_dependencies:
                queue = [d for d in (main_version.get("dependencies") or [])
                         if d.get("dependency_type") == "required" and d.get("project_id")]
                seen: set = set()
                while queue and len(done) <= MAX_DEPENDENCIES:
                    dep = queue.pop(0)
                    pid = dep["project_id"]
                    if pid in seen or pid in have:
                        continue
                    seen.add(pid)
                    try:
                        dep_version = await _pick_version(client, container, pid, dep.get("version_id"))
                        dep_target = _target_dir(container, dep_version, None)
                        done.append({**await _download_into(client, container, dep_version, dep_target),
                                     "role": "dependency"})
                        have.add(pid)
                        queue.extend(d for d in (dep_version.get("dependencies") or [])
                                     if d.get("dependency_type") == "required" and d.get("project_id"))
                    except HTTPException as exc:
                        skipped.append({"project_id": pid, "reason": str(exc.detail)})

            titles = await _projects(client, [d["project_id"] for d in done] + [s["project_id"] for s in skipped])
            for entry in done + skipped:
                entry["title"] = (titles.get(entry["project_id"]) or {}).get("title") or entry.get("filename") or entry["project_id"]

        # Beim Update die alte Datei entfernen (nur wenn der Name sich geaendert hat).
        if payload.replace_file and SAFE_JAR_RE.match(payload.replace_file) and payload.replace_file != done[0]["filename"]:
            for d in _ext_dirs(container):
                _exec(container, ["rm", "-f", f"{d}/{payload.replace_file}"])

        log.info("Installiert in %s: %s", container.name, ", ".join(d["filename"] for d in done))
        return {"status": "installed", "installed": done, "skipped": skipped, "needs_restart": True}

    @app.get("/api/servers/{server_id}/ext/installed")
    async def ext_installed(server_id: str, check_updates: bool = True) -> Dict[str, Any]:
        container = m._get_container(server_id)
        items = _scan_installed(container)
        modrinth_ok = True
        async with httpx.AsyncClient() as client:
            try:
                await _identify(client, items)
                if check_updates:
                    await _check_updates(client, container, items)
            except HTTPException:
                modrinth_ok = False
        for item in items:
            item.setdefault("project", None)
            item.setdefault("update", None)
            item.setdefault("version_number", None)
        return {
            "directories": _ext_dirs(container),
            "items": items,
            "updates": sum(1 for i in items if i.get("update")),
            "modrinth_ok": modrinth_ok,
        }

    @app.post("/api/servers/{server_id}/ext/installed/toggle")
    def ext_toggle(server_id: str, payload: ToggleRequest) -> Dict[str, Any]:
        container = m._get_container(server_id)
        found = _find_installed(container, payload.filename)
        name = found["filename"]
        is_enabled = not name.endswith(".disabled")
        if is_enabled == payload.enabled:
            return {"status": "unchanged", "filename": name, "enabled": is_enabled}
        new_name = name[: -len(".disabled")] if payload.enabled else f"{name}.disabled"
        code, out = _exec(container, ["mv", f"{found['directory']}/{name}", f"{found['directory']}/{new_name}"])
        if code != 0:
            raise HTTPException(500, f"Umbenennen fehlgeschlagen: {out}")
        return {"status": "ok", "filename": new_name, "enabled": payload.enabled, "needs_restart": True}

    @app.delete("/api/servers/{server_id}/ext/installed")
    def ext_delete(server_id: str, filename: str) -> Dict[str, Any]:
        container = m._get_container(server_id)
        found = _find_installed(container, filename)
        code, out = _exec(container, ["rm", "-f", f"{found['directory']}/{found['filename']}"])
        if code != 0:
            raise HTTPException(500, f"Loeschen fehlgeschlagen: {out}")
        return {"status": "deleted", "filename": found["filename"], "needs_restart": True}

    @app.post("/api/servers/{server_id}/ext/update")
    async def ext_update(server_id: str, payload: UpdateRequest) -> Dict[str, Any]:
        container = m._get_container(server_id)
        items = _scan_installed(container)
        updated: List[Dict[str, Any]] = []
        failed: List[Dict[str, Any]] = []
        async with httpx.AsyncClient() as client:
            await _identify(client, items)
            await _check_updates(client, container, items)
            todo = [i for i in items if i.get("update") and (not payload.filename or i["filename"] == payload.filename)]
            if payload.filename and not todo:
                raise HTTPException(404, "Fuer diese Datei gibt es kein Update")
            for item in todo:
                try:
                    version = await _mr_get(client, f"/version/{item['update']['version_id']}")
                    res = await _download_into(client, container, version, item["directory"])
                    if res["filename"] != item["filename"]:
                        _exec(container, ["rm", "-f", f"{item['directory']}/{item['filename']}"])
                    if not item["enabled"]:
                        _exec(container, ["mv", f"{item['directory']}/{res['filename']}",
                                          f"{item['directory']}/{res['filename']}.disabled"])
                    _UPDATE_CACHE.pop(item["sha1"], None)
                    updated.append({"from": item["filename"], "to": res["filename"],
                                    "version_number": res["version_number"],
                                    "title": (item.get("project") or {}).get("title") or res["filename"]})
                except HTTPException as exc:
                    failed.append({"filename": item["filename"], "reason": str(exc.detail)})
        return {"status": "ok", "updated": updated, "failed": failed, "needs_restart": bool(updated)}

    # ----------------------------------------------------- Server-Konfiguration
    @app.put("/api/servers/{server_id}/config")
    def update_server_config(server_id: str, payload: ConfigRequest) -> Dict[str, Any]:
        """
        Aendert Software, Minecraft-Version und RAM. Docker kann Umgebung und
        Labels eines Containers nicht nachtraeglich aendern, deshalb wird er
        entfernt und mit demselben Namen, Port und Welt-Volume neu erstellt.
        """
        if payload.software not in m.SOFTWARE_TYPE_MAP:
            raise HTTPException(400, f"Unbekannte Software: {payload.software}")
        if not re.match(r"^[A-Za-z0-9._\-]+$", payload.version):
            raise HTTPException(400, "Ungueltige Version")
        old = m._get_container(server_id)
        name = old.name
        was_running = (old.status or "").lower() == "running"
        port = None
        for binds in (old.attrs.get("HostConfig", {}).get("PortBindings") or {}).values():
            for b in binds or []:
                try:
                    port = int(b.get("HostPort"))
                except (TypeError, ValueError):
                    pass
        if port is None:
            port = m._next_free_port()

        # Eigene Umgebungsvariablen bleiben erhalten (z.B. von Hand gesetzte
        # itzg-Optionen); nur Laufzeit-Variablen des alten Images fliegen raus.
        skip = {"PATH", "HOME", "HOSTNAME", "JAVA_HOME", "JAVA_VERSION", "LANG", "LANGUAGE", "LC_ALL"}
        env: Dict[str, str] = {}
        for entry in (old.attrs.get("Config", {}).get("Env") or []):
            key, _, value = entry.partition("=")
            if key and key not in skip:
                env[key] = value
        env.setdefault("EULA", "TRUE")
        env.setdefault("TZ", "Europe/Berlin")
        env.update({"TYPE": m.SOFTWARE_TYPE_MAP[payload.software], "VERSION": payload.version,
                    "MEMORY": f"{payload.ram}G"})

        labels = dict(old.labels or {})
        labels.update({
            m.MANAGED_LABEL: "true",
            m.NAME_LABEL: old.labels.get(m.NAME_LABEL) or name,
            m.SOFTWARE_LABEL: payload.software,
            m.VERSION_LABEL: payload.version,
            m.RAM_LABEL: str(payload.ram),
            m.OPTIMIZER_LABEL: old.labels.get(m.OPTIMIZER_LABEL) or "false",
        })

        # Das Welt-Volume wird vom alten Container abgelesen, nicht geraten.
        volume = f"{name}-data"
        for mount in (old.attrs.get("Mounts") or []):
            if mount.get("Destination") == "/data" and (mount.get("Name") or mount.get("Source")):
                volume = mount.get("Name") or mount.get("Source")

        log.info("Konfiguration von %s -> %s %s, %d GB", name, payload.software, payload.version, payload.ram)
        parked = f"{name}-cc-alt"
        try:
            if was_running:
                try:
                    m._rcon(old, "save-all flush")
                except Exception:  # noqa: BLE001
                    pass
                old.stop(timeout=30)
            # Der alte Container wird erst geparkt und nur entfernt, wenn der neue
            # steht. Schlaegt das Erstellen fehl, kommt der alte zurueck.
            old.rename(parked)
        except m.APIError as exc:
            log.error("Docker-Fehler beim Umbau: %s", exc)
            raise HTTPException(500, f"Docker konnte den Server nicht anhalten: {exc.explanation or exc}")
        try:
            new = m.docker_client().containers.create(
                image=m.MC_IMAGE, name=name, detach=True, tty=True, stdin_open=True,
                environment=env, labels=labels, ports={"25565/tcp": port},
                volumes={volume: {"bind": "/data", "mode": "rw"}},
                mem_limit=f"{payload.ram}g", restart_policy={"Name": "unless-stopped"},
            )
        except m.APIError as exc:
            log.error("Docker-Fehler beim Umbau, stelle alten Container wieder her: %s", exc)
            try:
                old.rename(name)
                if was_running:
                    old.start()
            except m.APIError as exc2:
                log.error("Wiederherstellen fehlgeschlagen: %s", exc2)
            raise HTTPException(500, f"Docker konnte den Server nicht neu erstellen, der alte Stand laeuft weiter: {exc.explanation or exc}")
        try:
            old.remove(force=True, v=False)
            if was_running:
                new.start()
        except m.APIError as exc:
            log.error("Docker-Fehler nach dem Umbau: %s", exc)
            raise HTTPException(500, f"Server neu erstellt, aber nicht gestartet: {exc.explanation or exc}")
        time.sleep(0.3)
        new.reload()
        return m._container_to_dto(new, with_stats=False)

    # ------------------------------------------------------------ Datei-Browser
    def _fs_path(raw: str, allow_root: bool = True) -> str:
        """Normalisiert einen Pfad und stellt sicher, dass er in /data bleibt."""
        raw = (raw or "/").replace("\\", "/")
        if "\x00" in raw:
            raise HTTPException(400, "Ungueltiger Pfad")
        full = posixpath.normpath(posixpath.join("/data", raw.lstrip("/")))
        if full != "/data" and not full.startswith("/data/"):
            raise HTTPException(400, "Pfad liegt ausserhalb des Server-Ordners")
        if full == "/data" and not allow_root:
            raise HTTPException(400, "Der Server-Ordner selbst kann nicht geaendert werden")
        return full

    def _rel(full: str) -> str:
        return "/" + full[len("/data"):].lstrip("/")

    @app.get("/api/servers/{server_id}/fs")
    def fs_list(server_id: str, path: str = "/") -> Dict[str, Any]:
        container = m._get_container(server_id)
        full = _fs_path(path)
        code, _ = _exec(container, ["test", "-d", full])
        if code != 0:
            raise HTTPException(404, "Ordner nicht gefunden")
        code, out = _exec(container, ["find", full, "-mindepth", "1", "-maxdepth", "1",
                                      "-printf", "%y\\t%s\\t%T@\\t%f\\n"])
        if code != 0:
            raise HTTPException(500, f"Ordner nicht lesbar: {out[:200]}")
        entries = []
        for line in out.splitlines():
            parts = line.split("\t", 3)
            if len(parts) != 4:
                continue
            kind, size, mtime, name = parts
            entries.append({
                "name": name,
                "type": "dir" if kind == "d" else "file",
                "size": int(size) if size.isdigit() else 0,
                "mtime": float(mtime) if mtime.replace(".", "", 1).isdigit() else 0,
            })
        entries.sort(key=lambda e: (e["type"] != "dir", e["name"].lower()))
        return {"path": _rel(full), "parent": None if full == "/data" else _rel(posixpath.dirname(full)),
                "entries": entries}

    @app.get("/api/servers/{server_id}/fs/file")
    def fs_read(server_id: str, path: str) -> Dict[str, Any]:
        container = m._get_container(server_id)
        full = _fs_path(path, allow_root=False)
        code, out = _exec(container, ["stat", "-c", "%s", full])
        if code != 0:
            raise HTTPException(404, "Datei nicht gefunden")
        size = int(out.strip()) if out.strip().isdigit() else 0
        if size > MAX_TEXT_KB * 1024:
            raise HTTPException(413, f"Datei ist groesser als {MAX_TEXT_KB} KB - bitte herunterladen")
        try:
            bits, _stat = container.get_archive(full)
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(404, f"Datei nicht lesbar: {exc}")
        with tarfile.open(fileobj=io.BytesIO(b"".join(bits)), mode="r") as tar:
            member = next((x for x in tar.getmembers() if x.isfile()), None)
            if member is None:
                raise HTTPException(400, "Das ist keine Datei")
            raw = tar.extractfile(member).read()  # type: ignore[union-attr]
        if b"\x00" in raw[:4096]:
            raise HTTPException(415, "Binaerdatei - kann nicht als Text geoeffnet werden")
        return {"path": _rel(full), "content": raw.decode("utf-8", errors="replace"), "size": size}

    @app.put("/api/servers/{server_id}/fs/file")
    def fs_write(server_id: str, payload: FsWriteRequest) -> Dict[str, Any]:
        container = m._get_container(server_id)
        full = _fs_path(payload.path, allow_root=False)
        if len(payload.content.encode("utf-8")) > MAX_TEXT_KB * 1024:
            raise HTTPException(413, f"Datei ueberschreitet Limit von {MAX_TEXT_KB} KB")
        code, _ = _exec(container, ["test", "-d", full])
        if code == 0:
            raise HTTPException(400, "Unter diesem Namen existiert bereits ein Ordner")
        m._write_file_into_container(container, full, payload.content)
        parent = posixpath.dirname(full)
        _sh(container, f"chown $(stat -c '%u:%g' {shlex.quote(parent)}) {shlex.quote(full)} 2>/dev/null || true")
        return {"status": "saved", "path": _rel(full)}

    @app.post("/api/servers/{server_id}/fs/mkdir")
    def fs_mkdir(server_id: str, payload: FsPathRequest) -> Dict[str, Any]:
        container = m._get_container(server_id)
        full = _fs_path(payload.path, allow_root=False)
        code, out = _exec(container, ["mkdir", "-p", full])
        if code != 0:
            raise HTTPException(500, f"Ordner konnte nicht angelegt werden: {out[:200]}")
        parent = posixpath.dirname(full)
        _sh(container, f"chown $(stat -c '%u:%g' {shlex.quote(parent)}) {shlex.quote(full)} 2>/dev/null || true")
        return {"status": "created", "path": _rel(full)}

    @app.post("/api/servers/{server_id}/fs/rename")
    def fs_rename(server_id: str, payload: FsRenameRequest) -> Dict[str, Any]:
        container = m._get_container(server_id)
        full = _fs_path(payload.path, allow_root=False)
        if not SAFE_NAME_RE.match(payload.new_name or "") or payload.new_name in (".", ".."):
            raise HTTPException(400, "Ungueltiger Name")
        target = posixpath.join(posixpath.dirname(full), payload.new_name)
        code, _ = _exec(container, ["test", "-e", target])
        if code == 0:
            raise HTTPException(409, "Unter diesem Namen existiert bereits etwas")
        code, out = _exec(container, ["mv", full, target])
        if code != 0:
            raise HTTPException(500, f"Umbenennen fehlgeschlagen: {out[:200]}")
        return {"status": "renamed", "path": _rel(target)}

    @app.delete("/api/servers/{server_id}/fs")
    def fs_delete(server_id: str, path: str) -> Dict[str, Any]:
        container = m._get_container(server_id)
        full = _fs_path(path, allow_root=False)
        code, _ = _exec(container, ["test", "-e", full])
        if code != 0:
            raise HTTPException(404, "Nicht gefunden")
        code, out = _exec(container, ["rm", "-rf", full])
        if code != 0:
            raise HTTPException(500, f"Loeschen fehlgeschlagen: {out[:200]}")
        return {"status": "deleted", "path": _rel(full)}

    @app.post("/api/servers/{server_id}/fs/upload")
    async def fs_upload(server_id: str, path: str = "/", file: UploadFile = File(...)) -> Dict[str, Any]:
        container = m._get_container(server_id)
        directory = _fs_path(path)
        name = os.path.basename((file.filename or "").replace("\\", "/"))
        if not SAFE_NAME_RE.match(name) or name in (".", ".."):
            raise HTTPException(400, "Ungueltiger Dateiname")
        content = await file.read()
        if len(content) > m.MAX_UPLOAD_MB * 1024 * 1024:
            raise HTTPException(413, f"Datei ueberschreitet Limit von {m.MAX_UPLOAD_MB} MB")
        m._ensure_plugin_dir(container, directory)
        m._put_file_into_container(container, directory, name, content)
        full = f"{directory}/{name}"
        _sh(container, f"chown $(stat -c '%u:%g' {shlex.quote(directory)}) {shlex.quote(full)} 2>/dev/null || true")
        return {"status": "uploaded", "path": _rel(full), "size": len(content)}

    @app.get("/api/servers/{server_id}/fs/download")
    def fs_download(server_id: str, path: str) -> Response:
        container = m._get_container(server_id)
        full = _fs_path(path, allow_root=False)
        code, out = _exec(container, ["stat", "-c", "%F\t%s", full])
        if code != 0:
            raise HTTPException(404, "Nicht gefunden")
        kind, _, size = out.strip().partition("\t")
        if "directory" in kind:
            raise HTTPException(400, "Ordner koennen nicht direkt heruntergeladen werden (Backup nutzen)")
        if size.isdigit() and int(size) > 512 * 1024 * 1024:
            raise HTTPException(413, "Datei ist groesser als 512 MB")
        bits, _stat = container.get_archive(full)
        with tarfile.open(fileobj=io.BytesIO(b"".join(bits)), mode="r") as tar:
            member = next((x for x in tar.getmembers() if x.isfile()), None)
            if member is None:
                raise HTTPException(400, "Das ist keine Datei")
            raw = tar.extractfile(member).read()  # type: ignore[union-attr]
        filename = posixpath.basename(full).replace('"', "")
        return Response(content=raw, media_type="application/octet-stream",
                        headers={"Content-Disposition": f'attachment; filename="{filename}"'})

    # ------------------------------------------- Whitelist, Operatoren und Bans
    def _read_json_list(container: Any, path: str) -> List[Dict[str, Any]]:
        try:
            data = json.loads(m._read_file_from_container(container, path) or "[]")
            return data if isinstance(data, list) else []
        except Exception:  # noqa: BLE001 - fehlende oder kaputte Datei = leere Liste
            return []

    @app.get("/api/servers/{server_id}/access")
    def access_lists(server_id: str) -> Dict[str, Any]:
        container = m._get_container(server_id)
        whitelist_on = False
        try:
            props = m._read_file_from_container(container, "/data/server.properties")
            match = re.search(r"^white-list\s*=\s*(\w+)", props, re.MULTILINE)
            whitelist_on = bool(match and match.group(1).lower() == "true")
        except Exception:  # noqa: BLE001
            pass
        return {
            "running": (container.status or "").lower() == "running",
            "whitelist_enabled": whitelist_on,
            "whitelist": [{"name": e.get("name")} for e in _read_json_list(container, "/data/whitelist.json") if e.get("name")],
            "ops": [{"name": e.get("name"), "level": e.get("level")} for e in _read_json_list(container, "/data/ops.json") if e.get("name")],
            "banned": [{"name": e.get("name"), "reason": e.get("reason"), "created": e.get("created")}
                       for e in _read_json_list(container, "/data/banned-players.json") if e.get("name")],
        }

    @app.post("/api/servers/{server_id}/access")
    def access_change(server_id: str, payload: AccessRequest) -> Dict[str, Any]:
        container = m._get_container(server_id)
        if payload.list not in ("whitelist", "ops", "banned") or payload.action not in ("add", "remove"):
            raise HTTPException(400, "Unbekannte Liste oder Aktion")
        if not PLAYER_RE.match(payload.player or ""):
            raise HTTPException(400, "Ungueltiger Spielername")
        if (container.status or "").lower() != "running":
            raise HTTPException(409, "Der Server muss laufen, damit die Liste geaendert werden kann")
        reason = re.sub(r"[\r\n]", " ", payload.reason or "").strip()[:120]
        commands = {
            ("whitelist", "add"): f"whitelist add {payload.player}",
            ("whitelist", "remove"): f"whitelist remove {payload.player}",
            ("ops", "add"): f"op {payload.player}",
            ("ops", "remove"): f"deop {payload.player}",
            ("banned", "add"): f"ban {payload.player} {reason}".strip(),
            ("banned", "remove"): f"pardon {payload.player}",
        }
        code, out = m._rcon(container, commands[(payload.list, payload.action)])
        if code != 0:
            raise HTTPException(502, f"Befehl fehlgeschlagen: {out[:200]}")
        return {"status": "ok", "output": out.strip()}

    # ------------------------------------------------------ VAULT-OS-Prototyp
    if (VAULT_DIR / "index.html").is_file():
        @app.get("/vault")
        def vault_redirect() -> RedirectResponse:
            return RedirectResponse("/vault/")

        app.mount("/vault", StaticFiles(directory=str(VAULT_DIR), html=True), name="vault")
        log.info("VAULT-OS-Prototyp wird unter /vault ausgeliefert (%s)", VAULT_DIR)
    else:
        @app.get("/vault/")
        @app.get("/vault")
        def vault_missing() -> Response:
            return Response("Der VAULT-OS-Prototyp ist in diesem Build nicht enthalten.",
                            status_code=404, media_type="text/plain; charset=utf-8")
