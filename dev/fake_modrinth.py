"""
Tiny stand-in for the Modrinth API (v2) for local UI work without internet.

Run:  uvicorn dev.fake_modrinth:app --port 8898
and start the panel with CRAFTCONTROL_MODRINTH_BASE=http://127.0.0.1:8898/v2

Only the endpoints the panel uses exist, with a handful of made-up entries
that mimic the shape of real answers. File contents are FAKEJAR:<version id>.
"""
from __future__ import annotations

import hashlib
import json
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import Response

app = FastAPI(title="Fake Modrinth")
BASE = "http://127.0.0.1:8898"


def jar(version_id: str) -> bytes:
    return (f"FAKEJAR:{version_id}\n".encode()) * 4000


def _p(pid: str, title: str, desc: str, loaders: List[str], cats: List[str], downloads: int,
       author: str, deps: Optional[List[str]] = None, versions: int = 2, mc: Optional[List[str]] = None) -> Dict[str, Any]:
    return {"id": pid, "slug": pid, "title": title, "description": desc, "loaders": loaders,
            "categories": cats, "downloads": downloads, "followers": downloads // 400, "author": author,
            "deps": deps or [], "n": versions, "mc": mc or ["1.21.4", "1.21.1", "1.20.6"]}


PLUGIN = ["paper", "spigot", "bukkit", "purpur"]
PROJECTS = [
    _p("luckperms", "LuckPerms", "Ein Rechte-Plugin für Minecraft-Server: Gruppen, Vererbung und ein Web-Editor.", PLUGIN + ["fabric", "forge"], ["management", "utility"], 9_412_330, "lucko"),
    _p("essentialsx", "EssentialsX", "Über 100 nützliche Befehle: Homes, Warps, Kits, Wirtschaft und mehr.", PLUGIN, ["economy", "utility", "management"], 6_120_441, "EssentialsX", ["vault"]),
    _p("vault", "Vault", "Schnittstelle für Rechte, Chat und Wirtschaft, die viele Plugins voraussetzen.", PLUGIN, ["library", "economy"], 4_880_102, "milkbowl", versions=1),
    _p("worldedit", "WorldEdit", "Karten-Editor im Spiel: Auswahl, Pinsel, Schematics und Rückgängig.", PLUGIN + ["fabric", "forge", "neoforge"], ["utility", "worldgen"], 12_904_118, "sk89q"),
    _p("worldguard", "WorldGuard", "Schützt Regionen vor Griefing und regelt, wer wo was darf.", PLUGIN, ["management", "game-mechanics"], 3_415_009, "sk89q", ["worldedit"]),
    _p("chunky", "Chunky", "Generiert Chunks im Voraus, damit die Welt später flüssig lädt.", PLUGIN + ["fabric", "forge", "neoforge"], ["optimization", "worldgen"], 7_300_871, "pop4959"),
    _p("geyser", "Geyser", "Lässt Bedrock-Spieler (Handy, Konsole) auf Java-Servern mitspielen.", PLUGIN + ["fabric", "neoforge"], ["utility", "social"], 2_044_515, "GeyserMC"),
    _p("simple-voice-chat", "Simple Voice Chat", "Sprachchat mit Reichweite direkt im Spiel.", PLUGIN + ["fabric", "forge", "neoforge", "quilt"], ["social", "utility"], 31_201_776, "henkelmax"),
    _p("coreprotect", "CoreProtect", "Protokolliert Blockänderungen und rollt Griefing zurück.", PLUGIN, ["management", "utility"], 2_870_400, "Intelli"),
    _p("fabric-api", "Fabric API", "Grundbibliothek, die die meisten Fabric-Mods brauchen.", ["fabric", "quilt"], ["library"], 98_441_020, "modmuss50"),
    _p("lithium", "Lithium", "Optimiert Spielphysik, Mob-KI und Block-Ticks, ohne das Verhalten zu ändern.", ["fabric", "quilt", "neoforge"], ["optimization"], 44_190_233, "CaffeineMC"),
    _p("ferrite-core", "FerriteCore", "Senkt den Speicherverbrauch von Minecraft deutlich.", ["fabric", "forge", "neoforge", "quilt"], ["optimization"], 51_332_870, "malte0811"),
    _p("create-fabric", "Create Fabric", "Zahnräder, Förderbänder und Maschinen zum Automatisieren.", ["fabric", "quilt"], ["technology", "decoration"], 14_023_551, "Fabricators-of-Create", ["fabric-api"], mc=["1.21.1", "1.20.1"]),
    _p("terralith", "Terralith", "Fast 100 neue Biome mit überarbeitetem Gelände, ganz ohne neue Blöcke.", ["fabric", "forge", "neoforge", "quilt"], ["worldgen", "adventure"], 22_775_640, "Starmute"),
    _p("jade", "Jade", "Zeigt an, worauf du gerade schaust.", ["fabric", "forge", "neoforge"], ["utility"], 60_870_112, "Snownee"),
]
BY_ID = {p["id"]: p for p in PROJECTS}


def _versions(p: Dict[str, Any]) -> List[Dict[str, Any]]:
    out = []
    for i in range(p["n"], 0, -1):
        vid = f"{p['id']}-v{i}"
        data = jar(vid)
        number = f"{2 + (len(p['id']) % 5)}.{i * 3}.{len(p['title'])}"
        out.append({
            "id": vid, "project_id": p["id"], "name": f"{p['title']} {number}", "version_number": number,
            "version_type": "release" if i != p["n"] or p["n"] == 1 or p["id"] != "geyser" else "beta",
            "date_published": f"2026-{12 - (p['n'] - i) * 2:02d}-0{i}T10:00:00Z",
            "downloads": p["downloads"] // (p["n"] - i + 2),
            "game_versions": p["mc"], "loaders": p["loaders"], "featured": i == p["n"],
            "changelog": "Fehlerbehebungen und kleine Verbesserungen.",
            "dependencies": [{"project_id": d, "version_id": None, "file_name": None, "dependency_type": "required"} for d in p["deps"]],
            "files": [{"hashes": {"sha1": hashlib.sha1(data).hexdigest()}, "url": f"{BASE}/files/{vid}.jar",
                       "filename": f"{p['title'].replace(' ', '')}-{number}.jar", "primary": True, "size": len(data)}],
        })
    return out


ALL_VERSIONS = {v["id"]: v for p in PROJECTS for v in _versions(p)}
BY_HASH = {v["files"][0]["hashes"]["sha1"]: v for v in ALL_VERSIONS.values()}


def _project(p: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": p["id"], "slug": p["slug"], "title": p["title"], "description": p["description"],
        "body": f"# {p['title']}\n\n{p['description']}\n\n## Funktionen\n\n- Läuft auf dem Server\n- Wird aktiv gepflegt\n- Einstellungen in `config.yml`\n\nMehr dazu im Wiki.",
        "categories": p["categories"], "loaders": p["loaders"], "game_versions": p["mc"], "icon_url": None,
        "downloads": p["downloads"], "followers": p["followers"], "project_type": "mod",
        "client_side": "optional", "server_side": "required", "license": {"id": "MIT"},
        "updated": "2026-12-01T10:00:00Z", "source_url": f"https://example.invalid/{p['id']}",
        "wiki_url": None, "issues_url": None, "discord_url": None, "gallery": [],
    }


def _facets(raw: Optional[str]) -> List[List[str]]:
    try:
        return json.loads(raw) if raw else []
    except ValueError:
        return []


@app.get("/v2/search")
def search(query: str = "", facets: Optional[str] = None, index: str = "relevance", offset: int = 0, limit: int = 10) -> Dict[str, Any]:
    hits = []
    for p in PROJECTS:
        tags = set(p["categories"]) | set(p["loaders"])
        ok = True
        for group in _facets(facets):
            match = False
            for f in group:
                key, _, val = f.partition(":")
                if key == "categories" and val in tags:
                    match = True
                elif key == "versions" and val in p["mc"]:
                    match = True
                elif key in ("project_type", "server_side"):
                    match = True
            ok = ok and match
        if query and query.lower() not in (p["title"] + p["description"]).lower():
            ok = False
        if ok:
            hits.append({
                "project_id": p["id"], "slug": p["slug"], "title": p["title"], "description": p["description"],
                "categories": p["categories"] + p["loaders"], "display_categories": p["categories"],
                "client_side": "optional", "server_side": "required", "project_type": "mod",
                "downloads": p["downloads"], "follows": p["followers"], "icon_url": None, "author": p["author"],
                "date_modified": "2026-12-01T10:00:00Z", "latest_version": f"{p['id']}-v{p['n']}",
            })
    if index in ("downloads", "relevance"):
        hits.sort(key=lambda h: -h["downloads"])
    elif index == "follows":
        hits.sort(key=lambda h: -h["follows"])
    else:
        hits.sort(key=lambda h: h["title"])
    return {"hits": hits[offset:offset + limit], "offset": offset, "limit": limit, "total_hits": len(hits)}


@app.get("/v2/project/{pid}")
def project(pid: str) -> Dict[str, Any]:
    if pid not in BY_ID:
        raise HTTPException(404, "not found")
    return _project(BY_ID[pid])


@app.get("/v2/projects")
def projects(ids: str = "[]") -> List[Dict[str, Any]]:
    return [_project(BY_ID[i]) for i in json.loads(ids) if i in BY_ID]


@app.get("/v2/project/{pid}/version")
def project_versions(pid: str, loaders: Optional[str] = None, game_versions: Optional[str] = None) -> List[Dict[str, Any]]:
    if pid not in BY_ID:
        raise HTTPException(404, "not found")
    want_loaders = set(json.loads(loaders)) if loaders else None
    want_mc = set(json.loads(game_versions)) if game_versions else None
    out = []
    for v in ALL_VERSIONS.values():
        if v["project_id"] != pid:
            continue
        if want_loaders and not want_loaders & set(v["loaders"]):
            continue
        if want_mc and not want_mc & set(v["game_versions"]):
            continue
        out.append(v)
    return out


@app.get("/v2/version/{vid}")
def version(vid: str) -> Dict[str, Any]:
    if vid not in ALL_VERSIONS:
        raise HTTPException(404, "not found")
    return ALL_VERSIONS[vid]


@app.post("/v2/version_files")
async def version_files(request: Request) -> Dict[str, Any]:
    body = await request.json()
    return {h: BY_HASH[h] for h in body.get("hashes", []) if h in BY_HASH}


@app.post("/v2/version_files/update")
async def version_files_update(request: Request) -> Dict[str, Any]:
    body = await request.json()
    out = {}
    for h in body.get("hashes", []):
        v = BY_HASH.get(h)
        if v:
            newest = [x for x in ALL_VERSIONS.values() if x["project_id"] == v["project_id"]][0]
            out[h] = newest
    return out


@app.get("/files/{name}")
def files(name: str) -> Response:
    vid = name[:-4]
    if vid not in ALL_VERSIONS:
        raise HTTPException(404, "not found")
    return Response(content=jar(vid), media_type="application/java-archive")
